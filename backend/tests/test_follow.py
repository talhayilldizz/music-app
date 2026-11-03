
"""Follow API integration tests using a disposable PostgreSQL database.

Run as a script in a Python environment with backend and test dependencies.
Never uses the application database for test writes.
"""

import os
import unittest
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
from uuid import uuid4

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
            conn.execute("DELETE FROM follows")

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
