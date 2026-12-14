"""Integration tests in a new disposable PostgreSQL database, never the app DB.

Run: python tests/test_auth_security.py
The configured DB role must have CREATEDB. The database is removed in finally.
"""
import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit, urlunsplit
from uuid import uuid4

import jwt
import psycopg
from alembic import command
from alembic.config import Config
from cryptography.fernet import Fernet
from psycopg import sql
from psycopg.errors import UniqueViolation
from pydantic import SecretStr

ORIGINAL_URL = os.environ["DATABASE_URL"]
DB_NAME = "music_auth_test_" + uuid4().hex
parts = urlsplit(ORIGINAL_URL)
TEST_URL = urlunsplit((parts.scheme, parts.netloc, "/" + DB_NAME, parts.query, parts.fragment))
PSYCOPG_URL = TEST_URL.replace("postgresql+psycopg://", "postgresql://", 1)
ADMIN_URL = ORIGINAL_URL.replace("postgresql+psycopg://", "postgresql://", 1)


def migration_config():
    return Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))


class AuthSecurityTests(unittest.TestCase):
    def setUp(self):
        from fastapi.testclient import TestClient
        from app.main import app
        self.client = TestClient(app)
        with psycopg.connect(PSYCOPG_URL, autocommit=True) as conn:
            conn.execute("DELETE FROM auth_rate_limits")

    def tearDown(self):
        self.client.close()

    def register(self, suffix=None):
        suffix = suffix or uuid4().hex[:12]
        data = {"username": "u_" + suffix, "email": suffix + "@example.com", "password": "Test passphrase 12345!"}
        response = self.client.post("/auth/register", json=data)
        self.assertEqual(response.status_code, 201, response.text)
        return data, response

    def login(self, data):
        return self.client.post("/auth/login", json={"email": data["email"], "password": data["password"]})

    def test_migration_preserves_existing_user_and_matches_models(self):
        with psycopg.connect(PSYCOPG_URL) as conn:
            self.assertEqual(conn.execute("SELECT username FROM users WHERE email = 'Preserved@example.com'").fetchone()[0], "Preserved")
        command.check(migration_config())

    def test_registration_conflicts_and_hash_is_not_plaintext(self):
        data, first = self.register()
        duplicate = self.client.post("/auth/register", json=data)
        self.assertEqual(first.status_code, 201)
        self.assertEqual(duplicate.status_code, 409)
        self.assertIn("zaten kullanımda", duplicate.json()["detail"])
        email_conflict = {**data, "username": "new_" + uuid4().hex[:12]}
        username_conflict = {**data, "email": uuid4().hex + "@example.com"}
        for payload in (email_conflict, username_conflict):
            response = self.client.post("/auth/register", json=payload)
            self.assertEqual(response.status_code, 409)
            self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertNotIn("id", first.json())
        with psycopg.connect(PSYCOPG_URL) as conn:
            stored = conn.execute("SELECT password_hash FROM users WHERE email = %s", (data["email"],)).fetchone()[0]
            self.assertTrue(stored.startswith("$argon2id$"))
            self.assertNotEqual(stored, data["password"])

    def test_login_me_logout_and_replay_rejected(self):
        data, _ = self.register()
        response = self.login(data)
        self.assertEqual(response.status_code, 200, response.text)
        headers = {"Authorization": "Bearer " + response.json()["access_token"]}
        me = self.client.get("/auth/me", headers=headers)
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["email"], data["email"])
        self.assertNotIn("password_hash", me.text)
        self.assertEqual(me.headers["cache-control"], "no-store")
        self.assertEqual(self.client.post("/auth/logout", headers=headers).status_code, 204)
        self.assertEqual(self.client.get("/auth/me", headers=headers).status_code, 401)

    def test_logout_all_revokes_multiple_tokens(self):
        data, _ = self.register()
        tokens = [self.login(data).json()["access_token"] for _ in range(2)]
        headers = [{"Authorization": "Bearer " + token} for token in tokens]
        self.assertEqual(self.client.post("/auth/logout-all", headers=headers[0]).status_code, 204)
        for header in headers:
            self.assertEqual(self.client.get("/auth/me", headers=header).status_code, 401)

    def test_account_details_and_password_change(self):
        data, _ = self.register()
        headers = [{"Authorization": "Bearer " + self.login(data).json()["access_token"]} for _ in range(2)]
        updated = {**data, "username": "changed_" + uuid4().hex[:8], "email": uuid4().hex + "@example.com"}
        profile = self.client.patch(
            "/users/me", headers=headers[0], json={"username": updated["username"], "email": updated["email"]},
        )
        self.assertEqual(profile.status_code, 200, profile.text)
        self.assertEqual(profile.json()["username"], updated["username"])
        self.assertEqual(profile.json()["email"], updated["email"])
        endpoint = "/auth/change-password"
        replacement = "Replacement test password 123!"
        for wrong, expected in (("incorrect", 403), ("", 422)):
            response = self.client.post(endpoint, headers=headers[0], json={
                "current_password": wrong, "new_password": replacement,
            })
            self.assertEqual(response.status_code, expected, response.text)
            self.assertNotIn(replacement, response.text)
        self.assertEqual(self.client.get("/auth/me", headers=headers[1]).status_code, 200)
        response = self.client.post(endpoint, headers=headers[0], json={
            "current_password": data["password"], "new_password": replacement,
        })
        self.assertEqual(response.status_code, 204, response.text)
        self.assertEqual(response.headers["cache-control"], "no-store")
        for header in headers:
            self.assertEqual(self.client.get("/auth/me", headers=header).status_code, 401)
        self.assertEqual(self.login(updated).status_code, 401)
        self.assertEqual(self.login({**updated, "password": replacement}).status_code, 200)

    def test_confirmed_account_deletion_cascades_only_related_records(self):
        from app.core.config import settings
        from app.services.message_crypto import decrypt_message, encrypt_message

        test_key = SecretStr(Fernet.generate_key().decode("ascii"))
        self.enterContext(patch.object(settings, "MESSAGE_ENCRYPTION_KEY", test_key))
        unrelated_message = "Bağımsız test mesajı"

        owner, _ = self.register()
        peer, _ = self.register()
        outsider, _ = self.register()
        headers = {"Authorization": "Bearer " + self.login(owner).json()["access_token"]}
        with psycopg.connect(PSYCOPG_URL) as conn:
            owner_id, peer_id, outsider_id = [
                conn.execute("SELECT id FROM users WHERE email = %s", (user["email"],)).fetchone()[0]
                for user in (owner, peer, outsider)
            ]
            track_id = conn.execute(
                "INSERT INTO tracks (spotify_track_id, title, spotify_url) VALUES (%s, %s, %s) RETURNING id",
                ("T" * 22, "Test track", "https://open.spotify.com/track/" + "T" * 22),
            ).fetchone()[0]
            owner_post, peer_post = [
                conn.execute("INSERT INTO posts (user_id, track_id) VALUES (%s, %s) RETURNING id", (user_id, track_id))
                .fetchone()[0] for user_id in (owner_id, peer_id)
            ]
            with conn.cursor() as cursor:
                cursor.executemany(
                    "INSERT INTO comments (post_id, user_id, content) VALUES (%s, %s, 'Test yorum')",
                    ((owner_post, peer_id), (peer_post, owner_id), (peer_post, outsider_id)),
                )
                cursor.executemany(
                    "INSERT INTO post_likes (post_id, user_id) VALUES (%s, %s)",
                    ((owner_post, peer_id), (peer_post, owner_id), (peer_post, outsider_id)),
                )
                cursor.executemany(
                    """INSERT INTO song_messages (sender_id, receiver_id, message_type, text_content)
                    VALUES (%s, %s, 'text', %s)""",
                    (
                        (owner_id, peer_id, encrypt_message("Gönderilen test mesajı")),
                        (peer_id, owner_id, encrypt_message("Gelen test mesajı")),
                        (peer_id, outsider_id, encrypt_message(unrelated_message)),
                    ),
                )
            conn.execute(
                "INSERT INTO song_message_requests (id, sender_id, receiver_id, track_id) VALUES (%s, %s, %s, %s)",
                (uuid4(), outsider_id, owner_id, track_id),
            )
            conn.execute("INSERT INTO follows (follower_id, following_id) VALUES (%s, %s)", (owner_id, peer_id))
            streak_id = conn.execute(
                "INSERT INTO streaks (user_a_id, user_b_id) VALUES (%s, %s) RETURNING id",
                sorted((owner_id, peer_id)),
            ).fetchone()[0]
            conn.execute("INSERT INTO daily_exchanges (streak_id, exchange_date) VALUES (%s, CURRENT_DATE)", (streak_id,))

        endpoint = "/auth/delete-account"
        self.assertEqual(self.client.post(endpoint, json={"current_password": owner["password"], "confirm": True}).status_code, 401)
        for password, confirmed, expected in (("incorrect", True, 403), (owner["password"], False, 422)):
            response = self.client.post(endpoint, headers=headers, json={
                "current_password": password, "confirm": confirmed,
            })
            self.assertEqual(response.status_code, expected, response.text)
        self.assertEqual(self.client.get("/auth/me", headers=headers).status_code, 200)
        response = self.client.post(endpoint, headers=headers, json={"current_password": owner["password"], "confirm": True})
        self.assertEqual(response.status_code, 204, response.text)
        self.assertEqual(self.client.get("/auth/me", headers=headers).status_code, 401)
        self.assertEqual(self.login(owner).status_code, 401)
        self.assertEqual(self.login(peer).status_code, 200)
        with psycopg.connect(PSYCOPG_URL) as conn:
            self.assertIsNone(conn.execute("SELECT id FROM users WHERE id = %s", (owner_id,)).fetchone())
            self.assertIsNone(conn.execute("SELECT id FROM auth_sessions WHERE user_id = %s", (owner_id,)).fetchone())
            self.assertIsNone(conn.execute("SELECT id FROM posts WHERE id = %s", (owner_post,)).fetchone())
            for table in ("comments", "post_likes"):
                query = sql.SQL("SELECT post_id, user_id FROM {} WHERE post_id IN (%s, %s)").format(sql.Identifier(table))
                self.assertEqual(conn.execute(query, (owner_post, peer_post)).fetchall(), [(peer_post, outsider_id)])
            remaining_messages = conn.execute(
                "SELECT sender_id, receiver_id, text_content FROM song_messages"
            ).fetchall()
            self.assertEqual(len(remaining_messages), 1)
            sender_id, receiver_id, encrypted_content = remaining_messages[0]
            self.assertEqual((sender_id, receiver_id), (peer_id, outsider_id))
            self.assertEqual(decrypt_message(encrypted_content), unrelated_message)
            self.assertEqual(conn.execute("SELECT count(*) FROM song_message_requests").fetchone()[0], 0)
            self.assertIsNone(conn.execute("SELECT id FROM daily_exchanges WHERE streak_id = %s", (streak_id,)).fetchone())
            self.assertIsNotNone(conn.execute("SELECT id FROM tracks WHERE id = %s", (track_id,)).fetchone())

    def test_nonexistent_wrong_password_same_error(self):
        data, _ = self.register()
        response = self.client.post("/auth/login", json={"email": data["email"], "password": "wrong"})
        absent = self.client.post("/auth/login", json={"email": "absent@example.com", "password": "wrong"})
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json(), absent.json())

    def test_invalid_expired_and_unregistered_tokens(self):
        from app.core.config import settings
        from app.core.security import create_access_token
        data, _ = self.register()
        good = self.login(data).json()["access_token"]
        claims = jwt.decode(good, settings.SECRET_KEY.get_secret_value(), algorithms=[settings.ALGORITHM], audience=settings.JWT_AUDIENCE, issuer=settings.JWT_ISSUER)
        claims["exp"] = datetime.now(timezone.utc) - timedelta(seconds=1)
        expired = jwt.encode(claims, settings.SECRET_KEY.get_secret_value(), algorithm=settings.ALGORITHM)
        orphan = create_access_token(uuid4())
        for token in ["invalid", good + "x", expired, orphan]:
            self.assertEqual(self.client.get("/auth/me", headers={"Authorization": "Bearer " + token}).status_code, 401)
        self.assertEqual(self.client.get("/auth/me").status_code, 401)

    def test_account_limit_persists_across_ips(self):
        from app.core.config import settings
        for _ in range(settings.AUTH_LOGIN_ACCOUNT_LIMIT):
            result = self.client.post("/auth/login", json={"email": "limited@example.com", "password": "wrong"})
            self.assertEqual(result.status_code, 401)
        result = self.client.post("/auth/login", json={"email": "limited@example.com", "password": "wrong"})
        self.assertEqual(result.status_code, 429)
        self.assertGreater(int(result.headers["retry-after"]), 0)
        self.assertEqual(result.headers["cache-control"], "no-store")

    def test_atomic_shared_limiter_and_reset(self):
        from app.core.rate_limit import enforce_limit
        from fastapi import HTTPException
        key = "parallel:" + uuid4().hex
        def attempt(_):
            try:
                enforce_limit(key, 3, 60)
                return True
            except HTTPException as error:
                self.assertEqual(error.status_code, 429)
                return False
        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(attempt, range(8)))
        self.assertEqual(sum(results), 3)
        with psycopg.connect(PSYCOPG_URL, autocommit=True) as conn:
            conn.execute("UPDATE auth_rate_limits SET reset_at = CURRENT_TIMESTAMP - interval '1 second'")
        enforce_limit(key, 3, 60)

    def test_ip_limit_ignores_forged_forwarded_headers(self):
        from app.core.config import settings
        for index in range(settings.AUTH_REGISTER_IP_LIMIT + 1):
            response = self.client.post("/auth/register", json={"invalid": True}, headers={"X-Forwarded-For": "1.2.3." + str(index)})
        self.assertEqual(response.status_code, 429)

    def test_case_insensitive_indexes_and_concurrent_registration(self):
        data, _ = self.register()
        with self.assertRaises(UniqueViolation):
            with psycopg.connect(PSYCOPG_URL) as conn:
                conn.execute("INSERT INTO users(username,email,password_hash) VALUES(%s,%s,%s)", ("other_"+uuid4().hex[:8],data["email"].upper(),"not-a-real-hash"))
        suffix = uuid4().hex[:12]
        payload = {"username":"race_"+suffix,"email":suffix+"@example.com","password":"Test passphrase 12345!"}
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses=list(pool.map(lambda _: self.client.post("/auth/register",json=payload), range(2)))
        self.assertEqual(sorted(response.status_code for response in responses), [201, 409])
        with psycopg.connect(PSYCOPG_URL) as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM users WHERE lower(email) = %s",(payload["email"],)).fetchone()[0],1)

    def test_validation_does_not_echo_password_and_https_gate(self):
        from app.core.config import settings
        secret = "short7!"
        response=self.client.post("/auth/register",json={"username":"ok_user","email":"ok@example.com","password":secret})
        self.assertEqual(response.status_code,422)
        self.assertNotIn(secret,response.text)
        original=settings.REQUIRE_HTTPS
        try:
            settings.REQUIRE_HTTPS=True
            self.assertEqual(self.client.get("/",headers={"X-Forwarded-Proto":"https"}).status_code,400)
        finally:
            settings.REQUIRE_HTTPS=original


if __name__ == "__main__":
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(DB_NAME)))
    try:
        os.environ["DATABASE_URL"]=TEST_URL
        command.upgrade(migration_config(), "a83c19e04d52")
        with psycopg.connect(PSYCOPG_URL) as conn:
            conn.execute("INSERT INTO users(username,email,password_hash) VALUES('Preserved','Preserved@example.com','legacy-placeholder')")
        command.upgrade(migration_config(), "head")
        result=unittest.main(exit=False, verbosity=2).result
        success=result.wasSuccessful()
    finally:
        # Only this invocation's random, explicitly named test DB is removed.
        from app.database.session import engine
        engine.dispose()
        assert DB_NAME.startswith("music_auth_test_") and len(DB_NAME)==48
        with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
            admin.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(DB_NAME)))
    raise SystemExit(0 if success else 1)
