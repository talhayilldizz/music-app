
"""Follow API integration tests using a disposable PostgreSQL database.

Run as a script in a Python environment with backend and test dependencies.
Never uses the application database for test writes.
"""

import os
import unittest
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
from uuid import uuid4
from unittest.mock import patch

import psycopg
from alembic import command
from alembic.config import Config
from psycopg import sql

ORIGINAL_URL = os.environ["DATABASE_URL"]
DB_NAME = "music_follow_test_" + uuid4().hex

parts = urlsplit(ORIGINAL_URL)

TEST_URL = urlunsplit(
    (parts.scheme, parts.netloc, "/" + DB_NAME, parts.query, parts.fragment)
)

ADMIN_URL = ORIGINAL_URL.replace(
    "postgresql+psycopg://", "postgresql://", 1
)

TEST_PG_URL = TEST_URL.replace(
    "postgresql+psycopg://", "postgresql://", 1
)


def migration_config():
    return Config(
        str(Path(__file__).resolve().parents[1] / "alembic.ini")
    )


class FollowAPITests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from fastapi.testclient import TestClient
        from app.main import app

        cls.client = TestClient(app)
        cls.addClassCleanup(cls.client.close)
        cls.users = {}

        for label in ("a", "b", "c"):
            suffix = uuid4().hex[:12]
            username = f"follow_{label}_{suffix}"
            payload = {
                "username": username,
                "email": f"{username}@example.com",
                "password": "Test passphrase 12345!",
            }

            response = cls.client.post("/auth/register", json=payload)
            assert response.status_code == 201, response.text

            login = cls.client.post(
                "/auth/login",
                json={
                    "email": payload["email"],
                    "password": payload["password"],
                },
            )
            assert login.status_code == 200, login.text

            headers = {
                "Authorization": "Bearer " + login.json()["access_token"]
            }

            me = cls.client.get("/auth/me", headers=headers)
            assert me.status_code == 200, me.text

            cls.users[label] = {
                "id": me.json()["id"],
                "username": username,
                "headers": headers,
            }

    def setUp(self):
        # This connection points only to the disposable test database.
        assert urlsplit(TEST_PG_URL).path.lstrip("/") == DB_NAME

        with psycopg.connect(TEST_PG_URL) as conn:
            conn.execute("DELETE FROM notifications")
            conn.execute("DELETE FROM user_badges")
            conn.execute("DELETE FROM follows")
            conn.execute("DELETE FROM spotify_oauth_states")
            conn.execute("DELETE FROM spotify_accounts")
            conn.execute("DELETE FROM music_profiles")

    def test_suggestions_rank_shared_connections_and_exclude_existing_follows(self):
        a, b, c = (self.users[key] for key in ("a", "b", "c"))
        path = "/users/suggestions"
        self.assertEqual(self.client.get(path).status_code, 401)
        self.assertEqual(self.client.get(path, headers=a["headers"]).json()["items"], [])

        extra_ids = []
        with psycopg.connect(TEST_PG_URL) as conn:
            for label in ("d", "e"):
                username = f"suggest_{label}_{uuid4().hex[:10]}"
                extra_ids.append(str(conn.execute(
                    "INSERT INTO users (username, email, password_hash) VALUES (%s, %s, %s) RETURNING id",
                    (username, f"{username}@example.com", "unused-test-hash"),
                ).fetchone()[0]))
            d, e = extra_ids
            for source, target in (
                (a["id"], b["id"]), (a["id"], c["id"]),
                (b["id"], a["id"]), (b["id"], d), (b["id"], e),
                (c["id"], d), (c["id"], b["id"]), (d, e),
            ):
                conn.execute("INSERT INTO follows (follower_id, following_id) VALUES (%s, %s)", (source, target))

        response = self.client.get(path, params={"limit": 1}, headers=a["headers"])
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.assertEqual(response.json()["next_offset"], 1)
        first = response.json()["items"][0]
        self.assertEqual(first["id"], d)
        self.assertEqual(first["common_connections_count"], 2)
        self.assertFalse(first["is_following"])
        for private_field in ("email", "password_hash", "music_profile", "spotify_user_id"):
            self.assertNotIn(private_field, first)

        second = self.client.get(path, params={"limit": 1, "offset": 1}, headers=a["headers"]).json()
        self.assertEqual(second["items"][0]["id"], e)
        self.assertEqual(second["items"][0]["common_connections_count"], 1)
        self.assertIsNone(second["next_offset"])

        self.assertEqual(self.client.post(f"/users/{d}/follow", headers=a["headers"]).status_code, 204)
        updated = self.client.get(path, headers=a["headers"]).json()["items"]
        self.assertEqual([item["id"] for item in updated], [e])
        self.assertEqual(updated[0]["common_connections_count"], 2)
        self.assertEqual(self.client.post(f"/users/{e}/follow", headers=a["headers"]).status_code, 204)
        self.assertEqual(self.client.get(path, headers=a["headers"]).json()["items"], [])
        invalid = self.client.get(path, params={"limit": 51, "offset": -1}, headers=a["headers"])
        self.assertEqual(invalid.status_code, 422)

    def test_suggestions_include_music_matches_without_shared_connections(self):
        a, b, c = (self.users[key] for key in ("a", "b", "c"))
        with psycopg.connect(TEST_PG_URL) as conn:
            ids = {}
            for label in ("d", "e"):
                username = f"music_suggest_{label}_{uuid4().hex[:10]}"
                ids[label] = conn.execute(
                    "INSERT INTO users (username, email, password_hash) VALUES (%s, %s, %s) RETURNING id",
                    (username, f"{username}@example.com", "unused-test-hash"),
                ).fetchone()[0]
            for user_id, score, completed in (
                (a["id"], 8, True), (b["id"], 8, True), (ids["d"], 0, True),
                (ids["e"], 8, False),
            ):
                conn.execute(
                    """INSERT INTO music_profiles (
                        user_id, hip_hop, pop, rock, trap, drill, alternative_rock, rb,
                        analysis_comment, analyzed_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'Test yorumu',
                              CASE WHEN %s THEN now() END)""",
                    (user_id, *([score] * 7), completed),
                )
            conn.execute("INSERT INTO follows (follower_id, following_id) VALUES (%s, %s)", (a["id"], c["id"]))
            conn.execute("INSERT INTO follows (follower_id, following_id) VALUES (%s, %s)", (c["id"], ids["d"]))

        path = "/users/suggestions"
        first = self.client.get(path, headers=a["headers"], params={"limit": 1}).json()
        self.assertEqual(first["items"][0]["id"], b["id"])
        self.assertEqual(first["items"][0]["common_connections_count"], 0)
        self.assertTrue(first["items"][0]["music_match"])
        self.assertNotIn("music_compatibility", first["items"][0])
        self.assertIsNone(self.client.get(f"/users/{b['id']}", headers=a["headers"]).json()["music_profile"])
        second = self.client.get(path, headers=a["headers"], params={"limit": 1, "offset": 1}).json()
        self.assertEqual(second["items"][0]["id"], str(ids["d"]))
        self.assertEqual(second["items"][0]["common_connections_count"], 1)
        self.assertFalse(second["items"][0]["music_match"])
        self.assertIsNone(second["next_offset"])
        self.assertEqual(self.client.post(f"/users/{b['id']}/follow", headers=a["headers"]).status_code, 204)
        self.assertEqual([item["id"] for item in self.client.get(path, headers=a["headers"]).json()["items"]], [str(ids["d"])])

    def test_music_profile_requires_mutual_follow_and_hides_after_unfollow(self):
        viewer, owner = self.users["a"], self.users["b"]
        with psycopg.connect(TEST_PG_URL) as conn:
            conn.execute(
                """
                INSERT INTO music_profiles (
                    user_id, hip_hop, pop, rock, trap, drill, alternative_rock, rb,
                    analysis_comment, analyzed_at
                )
                VALUES (%s, 8, 3, 5, 6, 4, 7, 2, 'Test yorumu', now())
                """,
                (owner["id"],),
            )

        profile_url = f"/users/{owner['id']}"
        outgoing_url = f"{profile_url}/follow"
        incoming_url = f"/users/{viewer['id']}/follow"

        def music_profile():
            response = self.client.get(profile_url, headers=viewer["headers"])
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.headers["Cache-Control"], "no-store")
            return response.json()["music_profile"]

        self.assertIsNone(music_profile())
        self.assertEqual(self.client.post(outgoing_url, headers=viewer["headers"]).status_code, 204)
        self.assertIsNone(music_profile())
        self.assertEqual(self.client.post(incoming_url, headers=owner["headers"]).status_code, 204)
        profile = music_profile()
        self.assertEqual(profile["scores"]["hip_hop"], 8)
        self.assertEqual(profile["comment"], "Test yorumu")
        self.assertEqual(self.client.delete(incoming_url, headers=owner["headers"]).status_code, 204)
        self.assertIsNone(music_profile())
        self.assertEqual(self.client.post(incoming_url, headers=owner["headers"]).status_code, 204)
        self.assertEqual(self.client.delete(outgoing_url, headers=viewer["headers"]).status_code, 204)
        self.assertIsNone(music_profile())

    def test_music_compatibility_is_viewer_specific_and_requires_mutual_follow(self):
        a, b, c = (self.users[key] for key in ("a", "b", "c"))

        def save_scores(user, score):
            with psycopg.connect(TEST_PG_URL) as conn:
                conn.execute(
                    """
                    INSERT INTO music_profiles (
                        user_id, hip_hop, pop, rock, trap, drill, alternative_rock, rb,
                        analysis_comment, analyzed_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'Test yorumu', now())
                    ON CONFLICT (user_id) DO UPDATE SET
                        hip_hop = EXCLUDED.hip_hop, pop = EXCLUDED.pop,
                        rock = EXCLUDED.rock, trap = EXCLUDED.trap, drill = EXCLUDED.drill,
                        alternative_rock = EXCLUDED.alternative_rock, rb = EXCLUDED.rb
                    """,
                    (user["id"], *([score] * 7)),
                )

        def profile_for(viewer):
            response = self.client.get(f"/users/{b['id']}", headers=viewer["headers"])
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.headers["Cache-Control"], "no-store")
            return response.json()

        save_scores(b, 8)
        for viewer in (a, c):
            for source, target in ((viewer, b), (b, viewer)):
                response = self.client.post(f"/users/{target['id']}/follow", headers=source["headers"])
                self.assertEqual(response.status_code, 204, response.text)

        self.assertIsNone(profile_for(a)["music_compatibility"])
        save_scores(a, 6)
        save_scores(c, 2)
        self.assertEqual(profile_for(a)["music_compatibility"], 80)
        self.assertEqual(profile_for(c)["music_compatibility"], 40)
        self.assertEqual(profile_for(a)["music_profile"]["scores"]["pop"], 8)

        # A profile update changes the computed score on the next request.
        save_scores(b, 10)
        self.assertEqual(profile_for(a)["music_compatibility"], 60)
        self.assertEqual(profile_for(c)["music_compatibility"], 20)
        response = self.client.delete(f"/users/{a['id']}/follow", headers=b["headers"])
        self.assertEqual(response.status_code, 204, response.text)
        self.assertIsNone(profile_for(a)["music_compatibility"])
        self.assertIsNone(profile_for(a)["music_profile"])

    def test_spotify_profile_requires_mutual_follow_and_disconnect(self):
        a, b = self.users["a"], self.users["b"]
        path = f"/users/{a['id']}"
        initial = self.client.get(path, headers=b["headers"])
        self.assertEqual(initial.status_code, 200, initial.text)
        self.assertFalse(initial.json()["spotify_connected"])
        self.assertIsNone(initial.json()["spotify_profile_url"])

        profile_url = "https://open.spotify.com/user/public-test-user"
        with psycopg.connect(TEST_PG_URL) as conn:
            conn.execute(
                """INSERT INTO spotify_accounts
                    (user_id, spotify_user_id, spotify_profile_url,
                     access_token_encrypted, refresh_token_encrypted)
                    VALUES (%s, %s, %s, %s, %s)""",
                (a["id"], "immutable-test-account", profile_url, "encrypted-access", "encrypted-refresh"),
            )
        response = self.client.get(path, headers=b["headers"])
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.assertFalse(response.json()["spotify_visible"])
        self.assertFalse(response.json()["spotify_connected"])
        self.assertIsNone(response.json()["spotify_profile_url"])
        self.assertEqual(self.client.post(f"/users/{a['id']}/follow", headers=b["headers"]).status_code, 204)
        one_way = self.client.get(path, headers=b["headers"]).json()
        self.assertFalse(one_way["spotify_visible"])
        self.assertIsNone(one_way["spotify_profile_url"])
        self.assertEqual(self.client.post(f"/users/{b['id']}/follow", headers=a["headers"]).status_code, 204)
        response = self.client.get(path, headers=b["headers"])
        self.assertTrue(response.json()["spotify_visible"])
        self.assertTrue(response.json()["spotify_connected"])
        self.assertEqual(response.json()["spotify_profile_url"], profile_url)
        for field in ("email", "spotify_user_id", "access_token_encrypted", "refresh_token_encrypted"):
            self.assertNotIn(field, response.json())

        # Old links without URLs still show connected; invalid URLs are not exposed.
        for stored_url in (None, "https://attacker.test/user/example"):
            with psycopg.connect(TEST_PG_URL) as conn:
                conn.execute("UPDATE spotify_accounts SET spotify_profile_url = %s WHERE user_id = %s", (stored_url, a["id"]))
            data = self.client.get(path, headers=b["headers"]).json()
            self.assertTrue(data["spotify_connected"])
            self.assertIsNone(data["spotify_profile_url"])

        self.assertEqual(self.client.delete(f"/users/{b['id']}/follow", headers=a["headers"]).status_code, 204)
        hidden = self.client.get(path, headers=b["headers"]).json()
        self.assertFalse(hidden["spotify_visible"])
        self.assertFalse(hidden["spotify_connected"])
        self.assertIsNone(hidden["spotify_profile_url"])
        self.assertEqual(self.client.post(f"/users/{b['id']}/follow", headers=a["headers"]).status_code, 204)

        removed = self.client.delete("/spotify/disconnect", headers=a["headers"])
        self.assertEqual(removed.status_code, 204, removed.text)
        after = self.client.get(path, headers=b["headers"]).json()
        self.assertFalse(after["spotify_connected"])
        self.assertIsNone(after["spotify_profile_url"])

    def test_spotify_callback_saves_public_url_without_exposing_tokens(self):
        from app.services.spotify.oauth import hash_oauth_state
        from app.services.spotify.profile import SpotifyIdentity
        from app.services.spotify.tokens import SpotifyTokens

        a, b = self.users["a"], self.users["b"]
        c = self.users["c"]
        for follower in (b, c):
            followed = self.client.post(f"/users/{a['id']}/follow", headers=follower["headers"])
            self.assertEqual(followed.status_code, 204)
        state = uuid4().hex
        with psycopg.connect(TEST_PG_URL) as conn:
            session_id = conn.execute(
                "SELECT id FROM auth_sessions WHERE user_id = %s AND revoked_at IS NULL LIMIT 1",
                (a["id"],),
            ).fetchone()[0]
            conn.execute(
                """INSERT INTO spotify_oauth_states (user_id, state_hash, session_id, expires_at)
                VALUES (%s, %s, %s, clock_timestamp() + INTERVAL '10 minutes')""",
                (a["id"], hash_oauth_state(state), session_id),
            )
        tokens = SpotifyTokens(access_token="test-access", refresh_token="test-refresh", expires_in=3600,
                               token_type="Bearer", scope="user-top-read")
        identity = SpotifyIdentity(account_id="immutable-test-account",
                                   external_urls={"spotify": "https://open.spotify.com/user/public-test-user?si=share"})
        with patch("app.controllers.spotify_controller.exchange_authorization_code", return_value=tokens), \
             patch("app.controllers.spotify_controller.get_spotify_identity", return_value=identity), \
             patch("app.controllers.spotify_controller.encrypt_spotify_token", side_effect=lambda token: "encrypted:" + token):
            response = self.client.get("/spotify/callback", params={"state": state, "code": "fake-code"})
        self.assertEqual(response.status_code, 200, response.text)
        public = self.client.get(f"/users/{a['id']}", headers=b["headers"]).json()
        self.assertFalse(public["spotify_visible"])
        self.assertFalse(public["spotify_connected"])
        self.assertEqual([badge["name"] for badge in public["badges"]], ["Yeşil Işık"])
        self.assertIsNone(public["spotify_profile_url"])
        self.assertEqual(self.client.post(f"/users/{b['id']}/follow", headers=a["headers"]).status_code, 204)
        public = self.client.get(f"/users/{a['id']}", headers=b["headers"]).json()
        self.assertTrue(public["spotify_visible"])
        self.assertTrue(public["spotify_connected"])
        self.assertEqual(public["spotify_profile_url"], "https://open.spotify.com/user/public-test-user")
        hidden_from_c = self.client.get(f"/users/{a['id']}", headers=c["headers"]).json()
        self.assertFalse(hidden_from_c["spotify_visible"])
        self.assertIsNone(hidden_from_c["spotify_profile_url"])
        self.assertNotIn("test-access", str(public))
        self.assertNotIn("test-refresh", str(public))
        status = self.client.get("/spotify/status", headers=a["headers"])
        self.assertEqual(status.json()["spotify_profile_url"], public["spotify_profile_url"])
        # The consumed state cannot repeat the callback.
        repeated = self.client.get("/spotify/callback", params={"state": state, "code": "fake-code"})
        self.assertEqual(repeated.status_code, 400)

        # A canceled OAuth callback must not create notifications.
        failed_state = uuid4().hex
        with psycopg.connect(TEST_PG_URL) as conn:
            conn.execute(
                """INSERT INTO spotify_oauth_states (user_id, state_hash, session_id, expires_at)
                VALUES (%s, %s, %s, clock_timestamp() + INTERVAL '10 minutes')""",
                (a["id"], hash_oauth_state(failed_state), session_id),
            )
        rejected = self.client.get(
            "/spotify/callback", params={"state": failed_state, "error": "access_denied"}
        )
        self.assertEqual(rejected.status_code, 400)

        # Reauthorization fills URLs missing from accounts linked before migration.
        new_state = uuid4().hex
        with psycopg.connect(TEST_PG_URL) as conn:
            conn.execute("UPDATE spotify_accounts SET spotify_profile_url = NULL WHERE user_id = %s", (a["id"],))
            conn.execute(
                """INSERT INTO spotify_oauth_states (user_id, state_hash, session_id, expires_at)
                VALUES (%s, %s, %s, clock_timestamp() + INTERVAL '10 minutes')""",
                (a["id"], hash_oauth_state(new_state), session_id),
            )
        with patch("app.controllers.spotify_controller.exchange_authorization_code", return_value=tokens), \
             patch("app.controllers.spotify_controller.get_spotify_identity", return_value=identity), \
             patch("app.controllers.spotify_controller.encrypt_spotify_token", side_effect=lambda token: "encrypted:" + token):
            refreshed = self.client.get("/spotify/callback", params={"state": new_state, "code": "fake-new-code"})
        self.assertEqual(refreshed.status_code, 200, refreshed.text)
        updated = self.client.get(f"/users/{a['id']}", headers=b["headers"]).json()
        self.assertEqual(updated["spotify_profile_url"], public["spotify_profile_url"])
        self.assertEqual(updated["badges"], public["badges"])

        for follower in (b, c):
            items = self.client.get("/notifications", headers=follower["headers"]).json()["items"]
            self.assertEqual([(item["actor_id"], item["type"]) for item in items if item["type"] == "spotify_connected"], [(a["id"], "spotify_connected")])
        actor_items = self.client.get("/notifications", headers=a["headers"]).json()["items"]
        self.assertTrue(all(item["type"] == "follow" for item in actor_items))
        self.assertEqual(self.client.delete("/spotify/disconnect", headers=a["headers"]).status_code, 204)
        after_disconnect = self.client.get(f"/users/{a['id']}", headers=b["headers"]).json()
        self.assertEqual(after_disconnect["badges"], public["badges"])

    def test_notification_paging_and_read_ownership(self):
        a, b, c = (self.users[key] for key in ("a", "b", "c"))
        path = f"/users/{b['id']}/follow"
        self.assertEqual(self.client.get("/notifications").status_code, 401)
        for source in (a, c):
            self.assertEqual(self.client.post(path, headers=source["headers"]).status_code, 204)
            self.assertEqual(self.client.post(path, headers=source["headers"]).status_code, 409)

        headers = b["headers"]
        count = "/notifications/unread-count"
        self.assertEqual(self.client.get(count, headers=headers).json(), {"count": 2})
        page = self.client.get("/notifications?limit=1", headers=headers).json()
        self.assertEqual(page["next_offset"], 1)
        item = page["items"][0]
        self.assertEqual(item["actor_id"], c["id"])
        self.assertEqual(item["type"], "follow")
        self.assertIsNone(item["read_at"])
        second = self.client.get("/notifications?limit=1&offset=1", headers=headers).json()
        self.assertEqual(second["items"][0]["actor_id"], a["id"])
        self.assertIsNone(second["next_offset"])

        read_path = f"/notifications/{item['id']}/read"
        self.assertEqual(self.client.get("/notifications", headers=a["headers"]).json()["items"], [])
        self.assertEqual(self.client.patch(read_path, headers=a["headers"]).status_code, 404)
        self.assertEqual(self.client.patch("/notifications/read-all", headers=a["headers"]).status_code, 204)
        self.assertEqual(self.client.get(count, headers=headers).json(), {"count": 2})

        self.assertEqual(self.client.patch(read_path, headers=headers).status_code, 204)
        first_read = self.client.get("/notifications", headers=headers).json()["items"][0]["read_at"]
        self.assertIsNotNone(first_read)
        self.assertEqual(self.client.patch(read_path, headers=headers).status_code, 204)
        self.assertEqual(self.client.get(count, headers=headers).json(), {"count": 1})
        self.assertEqual(self.client.patch("/notifications/read-all", headers=headers).status_code, 204)
        self.assertEqual(self.client.get(count, headers=headers).json(), {"count": 0})
        items = self.client.get("/notifications", headers=headers).json()["items"]
        self.assertEqual(items[0]["read_at"], first_read)
        self.assertIsNotNone(items[1]["read_at"])

    def test_jwt_required(self):
        b_id = self.users["b"]["id"]

        requests = (
            ("GET", "/users/search?q=follow"),
            ("GET", f"/users/{b_id}"),
            ("GET", f"/users/{b_id}/followers"),
            ("GET", f"/users/{b_id}/following"),
            ("POST", f"/users/{b_id}/follow"),
            ("DELETE", f"/users/{b_id}/follow"),
        )

        for method, path in requests:
            with self.subTest(method=method, path=path):
                response = self.client.request(method, path)
                self.assertEqual(response.status_code, 401, response.text)

    def test_search_and_privacy(self):
        a = self.users["a"]
        b = self.users["b"]

        response = self.client.get(
            "/users/search",
            params={"q": b["username"], "limit": 20},
            headers=a["headers"],
        )

        self.assertEqual(response.status_code, 200, response.text)

        users = response.json()
        self.assertTrue(any(u["id"] == b["id"] for u in users))
        self.assertTrue(all(u["id"] != a["id"] for u in users))

        for user in users:
            self.assertNotIn("email", user)
            self.assertNotIn("password_hash", user)
            self.assertIn("is_following", user)

        invalid = self.client.get(
            "/users/search",
            params={"q": "a"},
            headers=a["headers"],
        )
        self.assertEqual(invalid.status_code, 422)

    def test_follow_and_unfollow(self):
        a = self.users["a"]
        b = self.users["b"]
        path = f"/users/{b['id']}/follow"

        response = self.client.post(path, headers=a["headers"])
        self.assertEqual(response.status_code, 204, response.text)

        with psycopg.connect(TEST_PG_URL) as conn:
            count = conn.execute(
                """
                SELECT COUNT(*)
                FROM follows
                WHERE follower_id = %s AND following_id = %s
                """,
                (a["id"], b["id"]),
            ).fetchone()[0]

        self.assertEqual(count, 1)

        duplicate = self.client.post(path, headers=a["headers"])
        self.assertEqual(duplicate.status_code, 409)

        self_follow = self.client.post(
            f"/users/{a['id']}/follow",
            headers=a["headers"],
        )
        self.assertEqual(self_follow.status_code, 400)

        missing_id = uuid4()
        missing = self.client.post(
            f"/users/{missing_id}/follow",
            headers=a["headers"],
        )
        self.assertEqual(missing.status_code, 404)

        removed = self.client.delete(path, headers=a["headers"])
        self.assertEqual(removed.status_code, 204)

        repeated = self.client.delete(path, headers=a["headers"])
        self.assertEqual(repeated.status_code, 204)

        with psycopg.connect(TEST_PG_URL) as conn:
            count = conn.execute(
                """
                SELECT COUNT(*)
                FROM follows
                WHERE follower_id = %s AND following_id = %s
                """,
                (a["id"], b["id"]),
            ).fetchone()[0]

        self.assertEqual(count, 0)

    def test_profile_counts_and_lists(self):
        a, b, c = (self.users[key] for key in ("a", "b", "c"))

        # A -> B, A -> C, C -> B, B -> C
        for source, target in (
            (a, b),
            (a, c),
            (c, b),
            (b, c),
        ):
            response = self.client.post(
                f"/users/{target['id']}/follow",
                headers=source["headers"],
            )
            self.assertEqual(response.status_code, 204, response.text)

        profile = self.client.get(
            f"/users/{b['id']}",
            headers=a["headers"],
        )
        self.assertEqual(profile.status_code, 200, profile.text)

        data = profile.json()
        self.assertEqual(data["followers_count"], 2)
        self.assertEqual(data["following_count"], 1)
        self.assertTrue(data["is_following"])
        self.assertNotIn("email", data)

        followers = self.client.get(
            f"/users/{b['id']}/followers",
            headers=a["headers"],
        )
        self.assertEqual(followers.status_code, 200)
        self.assertEqual(
            {u["id"] for u in followers.json()},
            {a["id"], c["id"]},
        )

        following = self.client.get(
            f"/users/{b['id']}/following",
            headers=a["headers"],
        )
        self.assertEqual(following.status_code, 200)
        self.assertEqual(
            [u["id"] for u in following.json()],
            [c["id"]],
        )
        self.assertTrue(following.json()[0]["is_following"])

        page1 = self.client.get(
            f"/users/{b['id']}/followers",
            params={"limit": 1, "offset": 0},
            headers=a["headers"],
        )
        page2 = self.client.get(
            f"/users/{b['id']}/followers",
            params={"limit": 1, "offset": 1},
            headers=a["headers"],
        )

        self.assertEqual(len(page1.json()), 1)
        self.assertEqual(len(page2.json()), 1)
        self.assertNotEqual(page1.json()[0]["id"], page2.json()[0]["id"])

    def test_invalid_and_missing_users(self):
        a = self.users["a"]
        missing = uuid4()

        for path in (
            f"/users/{missing}",
            f"/users/{missing}/followers",
            f"/users/{missing}/following",
        ):
            response = self.client.get(path, headers=a["headers"])
            self.assertEqual(response.status_code, 404, response.text)

        invalid = self.client.get(
            f"/users/{a['id']}/followers",
            params={"limit": 51, "offset": -1},
            headers=a["headers"],
        )
        self.assertEqual(invalid.status_code, 422)

    def test_revoked_token_rejected(self):
        a = self.users["a"]

        # Obtain a separate session so the other test token is unaffected.
        login = self.client.post(
            "/auth/login",
            json={
                "email": f"{a['username']}@example.com",
                "password": "Test passphrase 12345!",
            },
        )
        self.assertEqual(login.status_code, 200)

        headers = {
            "Authorization": "Bearer " + login.json()["access_token"]
        }

        logout = self.client.post("/auth/logout", headers=headers)
        self.assertEqual(logout.status_code, 204)

        response = self.client.get(
            "/users/search",
            params={"q": "follow"},
            headers=headers,
        )
        self.assertEqual(response.status_code, 401)


if __name__ == "__main__":
    created = False
    success = False

    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(
            sql.SQL("CREATE DATABASE {}").format(sql.Identifier(DB_NAME))
        )
        created = True

    try:
        os.environ["DATABASE_URL"] = TEST_URL
        command.upgrade(migration_config(), "head")

        result = unittest.main(exit=False, verbosity=2).result
        success = result.wasSuccessful()

    finally:
        if created:
            from app.database.session import engine

            engine.dispose()

            assert DB_NAME.startswith("music_follow_test_")

            with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
                admin.execute(
                    sql.SQL("DROP DATABASE {} WITH (FORCE)").format(
                        sql.Identifier(DB_NAME)
                    )
                )

            print("CLEANUP: Geçici PostgreSQL test veritabanı silindi.")

    raise SystemExit(0 if success else 1)
