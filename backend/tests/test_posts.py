"""Standalone integration tests. Creates/drops its own DB on DATABASE_URL server.
Spotify catalog boundary is mocked, JWT and PostgreSQL persistence are real.
"""

import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit, urlunsplit
from uuid import uuid4

import httpx
import psycopg
from psycopg import sql

DB_NAME = "music_posts_test_" + uuid4().hex
ADMIN = os.environ["DATABASE_URL"].replace("postgresql+psycopg://", "postgresql://", 1)
TEST_URL = urlunsplit(urlsplit(ADMIN)._replace(path="/" + DB_NAME))
TRACK = "A" * 22
ARTIST = "B" * 22


def track():
    return {
        "id": TRACK,
        "name": "Test Track",
        "artists": [{"id": ARTIST, "name": "Test Artist"}],
        "album": {
            "name": "Test Album",
            "images": [{"url": "https://i.scdn.co/image/test"}],
        },
        "is_playable": True,
    }


def spotify_get(path, params):
    if path == "search":
        return {
            "tracks": {
                "items": [track()],
                "next": "next" if params["offset"] == 0 else None,
            }
        }
    return track()


class PostTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from fastapi.testclient import TestClient
        from app.main import app

        cls.client = TestClient(app)
        cls.addClassCleanup(cls.client.close)
        cls.accounts = []
        for _ in range(2):
            name = "posts_" + uuid4().hex[:12]
            payload = {
                "username": name,
                "email": name + "@example.com",
                "password": "Test password 12345!",
            }
            assert cls.client.post("/auth/register", json=payload).status_code == 201
            login = cls.client.post(
                "/auth/login",
                json={"email": payload["email"], "password": payload["password"]},
            )
            headers = {"Authorization": "Bearer " + login.json()["access_token"]}
            cls.accounts.append(
                (cls.client.get("/auth/me", headers=headers).json()["id"], headers)
            )

    def setUp(self):
        self.a, self.auth = self.accounts[0]
        self.b, self.other = self.accounts[1]
        token_patch = patch(
            "app.services.spotify.catalog.access_token",
            return_value="mock-catalog-token",
        )
        get_patch = patch(
            "app.services.spotify.catalog.spotify_get", side_effect=spotify_get
        )
        token_patch.start()
        self.http = get_patch.start()
        self.addCleanup(token_patch.stop)
        self.addCleanup(get_patch.stop)

    def publish(self, **overrides):
        data = {
            "request_id": str(uuid4()),
            "spotify_track_id": TRACK,
            "caption": "  A song  ",
        }
        data.update(overrides)
        return self.client.post("/posts", headers=self.auth, json=data)

    def test_search_pagination(self):
        for offset, next_offset in ((0, 1), (10, None)):
            response = self.client.get(
                f"/spotify/tracks/search?q=track&limit=10&offset={offset}",
                headers=self.auth,
            )
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()["next_offset"], next_offset)
            self.assertEqual(
                response.json()["items"][0]["artists"][0]["name"], "Test Artist"
            )
        for suffix in ("q=x", "q=ab&limit=11", "q=ab&offset=1001"):
            self.assertEqual(
                self.client.get(
                    "/spotify/tracks/search?" + suffix, headers=self.auth
                ).status_code,
                422,
            )

    def test_auth_validation(self):
        for method, path in (
            ("get", "/spotify/tracks/search?q=ab"),
            ("get", f"/users/{self.a}/posts"),
            ("post", "/posts"),
            ("delete", f"/posts/{uuid4()}"),
        ):
            self.assertEqual(getattr(self.client, method)(path).status_code, 401)
        for fields in (
            {"caption": "x" * 501},
            {"spotify_track_id": "bad"},
            {"user_id": self.b},
        ):
            self.assertEqual(self.publish(**fields).status_code, 422)

    def test_persist_retry_dedup_delete(self):
        request_id = str(uuid4())
        response = self.publish(request_id=request_id)
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual(response.json()["user_id"], self.a)
        self.assertEqual(response.json()["caption"], "A song")
        self.assertEqual(response.json()["track"]["title"], "Test Track")
        self.http.reset_mock()
        self.assertEqual(self.publish(request_id=request_id).json()["id"], request_id)
        self.http.assert_not_called()
        self.assertEqual(
            self.publish(request_id=request_id, caption="different").status_code, 409
        )
        blank = self.publish(caption=" ")
        self.assertEqual(blank.status_code, 201)
        self.assertIsNone(blank.json()["caption"])
        with psycopg.connect(TEST_URL) as connection:
            for table in ("tracks", "artists", "track_artists"):
                self.assertEqual(
                    connection.execute(
                        sql.SQL("SELECT count(*) FROM {}").format(sql.Identifier(table))
                    ).fetchone()[0],
                    1,
                )
        self.assertEqual(
            self.client.delete(f"/posts/{request_id}", headers=self.other).status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(f"/posts/{request_id}", headers=self.auth).status_code,
            204,
        )
        self.assertEqual(
            self.client.delete(f"/posts/{request_id}", headers=self.auth).status_code,
            204,
        )
        ids = [
            p["id"]
            for p in self.client.get(
                f"/users/{self.a}/posts", headers=self.auth
            ).json()["items"]
        ]
        self.assertNotIn(request_id, ids)

    def test_profile_pagination(self):
        for _ in range(3):
            self.assertEqual(self.publish().status_code, 201)
        first = self.client.get(
            f"/users/{self.a}/posts?limit=2", headers=self.auth
        ).json()
        second = self.client.get(
            f'/users/{self.a}/posts?limit=2&offset={first["next_offset"]}',
            headers=self.other,
        ).json()
        self.assertFalse(
            {p["id"] for p in first["items"]} & {p["id"] for p in second["items"]}
        )
        self.assertEqual(
            self.client.get(f"/users/{uuid4()}/posts", headers=self.auth).status_code,
            404,
        )

    def test_spotify_errors(self):
        from fastapi import HTTPException
        from app.services.spotify.catalog import spotify_get as mocked_get

        self.get_patch_for_errors = mocked_get
        for status in (404, 503, 429, 502):
            mocked_get.side_effect = HTTPException(status, "Spotify unavailable")
            self.assertEqual(self.publish().status_code, status)
        mocked_get.side_effect = None
        mocked_get.return_value = {"is_playable": False}
        self.assertEqual(self.publish().status_code, 404)

    def test_concurrent_retry(self):
        request_id = str(uuid4())
        with ThreadPoolExecutor(max_workers=2) as executor:
            responses = list(
                executor.map(lambda _: self.publish(request_id=request_id), range(2))
            )
        self.assertEqual([r.status_code for r in responses], [201, 201])
        with psycopg.connect(TEST_URL) as connection:
            self.assertEqual(
                connection.execute(
                    "SELECT count(*) FROM posts WHERE id = %s", (request_id,)
                ).fetchone()[0],
                1,
            )


if __name__ == "__main__":
    with psycopg.connect(ADMIN, autocommit=True) as connection:
        connection.execute(
            sql.SQL("CREATE DATABASE {} ENCODING 'UTF8' TEMPLATE template0").format(
                sql.Identifier(DB_NAME)
            )
        )
    os.environ["DATABASE_URL"] = TEST_URL
    try:
        from alembic import command
        from alembic.config import Config

        command.upgrade(
            Config(str(Path(__file__).resolve().parents[1] / "alembic.ini")), "head"
        )
        unittest.main()
    finally:
        with psycopg.connect(ADMIN, autocommit=True) as connection:
            connection.execute(
                sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(DB_NAME))
            )
