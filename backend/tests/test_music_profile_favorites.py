"""Standalone tests using a disposable DB and mocked Spotify/OpenAI boundaries."""
import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
from uuid import uuid4

import psycopg
from psycopg import sql
from alembic import command
from fastapi import HTTPException

import test_follow as fixtures


class MusicFavoriteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixtures.FollowAPITests.setUpClass.__func__(cls)

    def setUp(self):
        fixtures.FollowAPITests.setUp(self)
        from app.schemas.music_profile_schema import GenreScores, MusicAnalysisCompleted

        self.completed = MusicAnalysisCompleted(
            status="completed", scores=GenreScores(**{genre: 7 for genre in GenreScores.model_fields}),
            comment="Test analizi",
        )
        self.headers = self.users["a"]["headers"]
        limit_patch = patch("app.routers.music_profile_router.enforce_limit")
        limit_patch.start()
        self.addCleanup(limit_patch.stop)
        analysis_patch = patch("app.controllers.music_profile_controller.analyze_music_preferences", return_value=self.completed)
        self.analysis = analysis_patch.start()
        self.addCleanup(analysis_patch.stop)

    def catalog(self, count=4):
        from app.schemas.post_schema import CatalogArtist, CatalogTrack
        artists = [CatalogArtist(id=uuid4().hex[:22], name=f"Artist {index}") for index in range(count)]
        tracks = [CatalogTrack(
            id=uuid4().hex[:22], title=f"Song {index}", album_name="Album",
            spotify_url="https://open.spotify.com/track/example", cover_image_url=None,
            artists=[artists[index]],
        ) for index in range(count)]
        return artists, tracks

    def payload(self, artists, tracks):
        return {"source": "manual", "favorite_artist_ids": [a.id for a in artists],
                "favorite_track_ids": [t.id for t in tracks]}

    def submit(self, artists, tracks):
        with patch("app.controllers.music_profile_controller.get_artist", side_effect={a.id: a for a in artists}.__getitem__), \
             patch("app.controllers.music_profile_controller.get_track", side_effect={t.id: t for t in tracks}.__getitem__):
            return self.client.post("/music-profile/analyze", headers=self.headers, json=self.payload(artists, tracks))

    def read(self):
        response = self.client.get("/music-profile/me", headers=self.headers)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_manual_catalog_is_reused_and_first_three_are_referenced(self):
        artists, tracks = self.catalog()
        public_path = f"/users/{self.users['a']['id']}"
        other_headers = self.users["b"]["headers"]
        self.analysis.side_effect = HTTPException(502, "Test API failure")
        self.assertEqual(self.submit(artists, tracks).status_code, 502)
        self.assertEqual(self.client.get(public_path, headers=other_headers).json()["badges"], [])
        self.analysis.side_effect = None

        response = self.submit(artists, tracks)
        self.assertEqual(response.status_code, 200, response.text)
        result = response.json()
        self.assertEqual([a["id"] for a in result["favorite_artists"]], [a.id for a in artists[:3]])
        self.assertEqual([t["id"] for t in result["favorite_tracks"]], [t.id for t in tracks[:3]])
        self.assertEqual(self.read()["favorite_tracks"], result["favorite_tracks"])
        badges = self.client.get(public_path, headers=other_headers).json()["badges"]
        self.assertEqual([badge["name"] for badge in badges], ["Ritmimi Buldum"])

        with patch("app.controllers.music_profile_controller.get_artist") as get_artist, \
             patch("app.controllers.music_profile_controller.get_track") as get_track:
            repeated = self.client.post("/music-profile/analyze", headers=self.headers, json=self.payload(artists, tracks))
        self.assertEqual(repeated.status_code, 200, repeated.text)
        get_artist.assert_not_called()
        get_track.assert_not_called()
        with psycopg.connect(fixtures.TEST_PG_URL) as conn:
            for table, field, values in (
                ("artists", "spotify_artist_id", [a.id for a in artists]),
                ("tracks", "spotify_track_id", [t.id for t in tracks]),
            ):
                count = conn.execute(sql.SQL("SELECT count(*) FROM {} WHERE {} = ANY(%s)").format(
                    sql.Identifier(table), sql.Identifier(field)), (values,)).fetchone()[0]
                self.assertEqual(count, 4)
            linked = conn.execute(
                """SELECT t.spotify_track_id FROM music_profile_tracks f
                JOIN tracks t ON t.id = f.track_id JOIN music_profiles p ON p.id = f.music_profile_id
                WHERE p.user_id = %s ORDER BY f.position""", (self.users["a"]["id"],),
            ).fetchall()
            self.assertEqual([row[0] for row in linked], [t.id for t in tracks[:3]])

        public_profile = self.client.get(public_path, headers=other_headers).json()
        self.assertEqual(public_profile["badges"], badges)
        self.assertIsNone(public_profile["music_profile"])
        self.client.post(f"/users/{self.users['b']['id']}/follow", headers=self.headers)
        self.client.post(f"/users/{self.users['a']['id']}/follow", headers=other_headers)
        public = self.client.get(public_path, headers=other_headers).json()["music_profile"]
        self.assertEqual(public["favorite_tracks"], result["favorite_tracks"])

    def test_spotify_ranking_saves_all_items_and_links_first_three(self):
        artists, tracks = self.catalog(10)
        with patch("app.controllers.music_profile_controller.get_valid_access_token", return_value="test-token"), \
             patch("app.controllers.music_profile_controller.get_top_catalog_items", return_value=(artists, tracks)):
            response = self.client.post("/music-profile/analyze", headers=self.headers, json={"source": "spotify"})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(len(self.analysis.call_args.args[0].favorite_artists), 10)
        self.assertEqual([a["id"] for a in response.json()["favorite_artists"]], [a.id for a in artists[:3]])
        with psycopg.connect(fixtures.TEST_PG_URL) as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM tracks WHERE spotify_track_id = ANY(%s)",
                                          ([t.id for t in tracks],)).fetchone()[0], 10)

    def test_failures_preserve_previous_analysis_favorites_and_catalog(self):
        artists, tracks = self.catalog(3)
        self.assertEqual(self.submit(artists, tracks).status_code, 200)
        original = self.read()
        new_artists, new_tracks = self.catalog(3)
        self.analysis.side_effect = HTTPException(502, "Test API failure")
        self.assertEqual(self.submit(new_artists, new_tracks).status_code, 502)
        self.assertEqual(self.read(), original)
        self.analysis.side_effect = None

        from app.controllers.catalog_controller import save_catalog

        def fail_after_catalog(*args):
            save_catalog(*args)
            raise HTTPException(503, "Test transaction failure")

        with patch("app.controllers.music_profile_controller.save_catalog", side_effect=fail_after_catalog):
            self.assertEqual(self.submit(new_artists, new_tracks).status_code, 503)
        self.assertEqual(self.read(), original)
        with psycopg.connect(fixtures.TEST_PG_URL) as conn:
            count = conn.execute("SELECT count(*) FROM tracks WHERE spotify_track_id = ANY(%s)",
                                 ([t.id for t in new_tracks],)).fetchone()[0]
            self.assertEqual(count, 0)

    def test_duplicate_and_invalid_ids_are_rejected(self):
        artists, tracks = self.catalog(3)
        data = self.payload(artists, tracks)
        data["favorite_artist_ids"] = [artists[0].id] * 3
        self.assertEqual(self.client.post("/music-profile/analyze", headers=self.headers, json=data).status_code, 422)
        data = self.payload(artists, tracks)
        data["favorite_track_ids"][0] = "invalid"
        self.assertEqual(self.client.post("/music-profile/analyze", headers=self.headers, json=data).status_code, 422)
        self.analysis.assert_not_called()

    def test_concurrent_updates_keep_one_consistent_favorite_set(self):
        first_artists, first_tracks = self.catalog(3)
        second_artists, second_tracks = self.catalog(3)
        artist_catalog = {a.id: a for a in first_artists + second_artists}
        track_catalog = {t.id: t for t in first_tracks + second_tracks}
        with patch("app.controllers.music_profile_controller.get_artist", side_effect=artist_catalog.__getitem__), \
             patch("app.controllers.music_profile_controller.get_track", side_effect=track_catalog.__getitem__), \
             ThreadPoolExecutor(max_workers=2) as executor:
            futures = [executor.submit(self.client.post, "/music-profile/analyze", headers=self.headers,
                                       json=self.payload(artists, tracks))
                       for artists, tracks in ((first_artists, first_tracks), (second_artists, second_tracks))]
            for future in futures:
                response = future.result()
                self.assertEqual(response.status_code, 200, response.text)
        saved = self.read()
        selected_artists = [a["id"] for a in saved["favorite_artists"]]
        selected_tracks = [t["id"] for t in saved["favorite_tracks"]]
        self.assertIn((selected_artists, selected_tracks), [
            ([a.id for a in first_artists], [t.id for t in first_tracks]),
            ([a.id for a in second_artists], [t.id for t in second_tracks]),
        ])


if __name__ == "__main__":
    with psycopg.connect(fixtures.ADMIN_URL, autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(fixtures.DB_NAME)))
    try:
        os.environ["DATABASE_URL"] = fixtures.TEST_URL
        command.upgrade(fixtures.migration_config(), "head")
        result = unittest.main(exit=False, verbosity=2).result
    finally:
        from app.database.session import engine
        engine.dispose()
        assert fixtures.DB_NAME.startswith("music_follow_test_")
        with psycopg.connect(fixtures.ADMIN_URL, autocommit=True) as admin:
            admin.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(fixtures.DB_NAME)))
    raise SystemExit(0 if result.wasSuccessful() else 1)
