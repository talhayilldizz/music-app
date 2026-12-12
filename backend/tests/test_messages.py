"""Chat integration tests against a disposable PostgreSQL database."""

import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from unittest.mock import patch
from uuid import UUID, uuid4

import psycopg
from alembic import command
from fastapi import HTTPException
from psycopg import sql
from psycopg.rows import dict_row

import test_follow as fixtures


class MessageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from cryptography.fernet import Fernet
        from pydantic import SecretStr
        from app.core.config import settings

        previous_key = settings.MESSAGE_ENCRYPTION_KEY
        settings.MESSAGE_ENCRYPTION_KEY = SecretStr(Fernet.generate_key().decode("ascii"))
        cls.addClassCleanup(setattr, settings, "MESSAGE_ENCRYPTION_KEY", previous_key)
        fixtures.FollowAPITests.setUpClass.__func__(cls)

    def setUp(self):
        with psycopg.connect(fixtures.TEST_PG_URL) as db:
            db.execute("DELETE FROM song_message_requests")
            db.execute("DELETE FROM song_messages")
            db.execute("DELETE FROM daily_exchanges")
            db.execute("DELETE FROM streaks")
            db.execute("DELETE FROM notifications")
            db.execute("DELETE FROM follows")
            db.execute("DELETE FROM auth_rate_limits")

        def get_track(track_id):
            from app.schemas.post_schema import CatalogTrack

            if track_id == "Z" * 22:
                raise HTTPException(404, "Şarkı bulunamadı.")
            return CatalogTrack(
                id=track_id, title=f"Track {track_id[0]}", album_name=None, cover_image_url=None,
                spotify_url=f"https://open.spotify.com/track/{track_id}",
                artists=[{"id": "A" * 22, "name": "Artist"}],
            )

        catalog = patch("app.controllers.message_controller.get_track", side_effect=get_track)
        self.spotify = catalog.start()
        self.addCleanup(catalog.stop)

    def api(self, user, method, path, **kwargs):
        return self.client.request(method, f"/messages{path}", headers=self.users[user]["headers"], **kwargs)

    def draft(self, receiver, track="B"):
        return {"request_id": str(uuid4()), "receiver_id": self.users[receiver]["id"], "spotify_track_id": track * 22}

    def text_draft(self, receiver, content):
        return {
            "request_id": str(uuid4()), "receiver_id": self.users[receiver]["id"],
            "message_type": "text", "text_content": content,
        }

    def inbox(self, user, path=""):
        response = self.api(user, "GET", path)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["items"]

    def history_path(self, peer):
        return f"/with/{self.users[peer]['id']}"

    def follow(self, follower, followed):
        response = self.client.post(f"/users/{self.users[followed]['id']}/follow", headers=self.users[follower]["headers"])
        self.assertEqual(response.status_code, 204, response.text)

    def test_streak_requires_delivered_songs_and_counts_concurrent_replies_once(self):
        first = self.draft("b")
        self.assertEqual(self.api("a", "POST", "", json=first).json()["status"], "pending")
        path = self.history_path("b")
        self.assertFalse(self.api("a", "GET", path).json()["streak"]["viewer_sent_today"])
        decision = f"/requests/{first['request_id']}"
        self.assertEqual(self.api("b", "PATCH", decision, json={"status": "accepted"}).status_code, 200)
        self.assertEqual(self.api("b", "POST", "", json=self.text_draft("a", "nice song")).status_code, 200)
        streak = self.api("a", "GET", path).json()["streak"]
        self.assertTrue(streak["viewer_sent_today"])
        self.assertFalse(streak["peer_sent_today"])
        self.assertEqual(streak["current_streak"], 0)

        reply = self.draft("a")
        with ThreadPoolExecutor(max_workers=3) as pool:
            responses = list(pool.map(
                lambda payload: self.api("b", "POST", "", json=payload), [reply, reply, self.draft("a", "C")],
            ))
        self.assertEqual([response.status_code for response in responses], [200, 200, 200])
        for user, peer in (("a", "b"), ("b", "a")):
            streak = self.api(user, "GET", self.history_path(peer)).json()["streak"]
            self.assertEqual((streak["current_streak"], streak["longest_streak"]), (1, 1))
            self.assertTrue(streak["viewer_sent_today"] and streak["peer_sent_today"])
        self.assertEqual(self.api("c", "GET", path).json()["streak"]["longest_streak"], 0)

    def test_streak_uses_istanbul_midnight_and_keeps_longest_after_a_gap(self):
        from app.controllers.streak_controller import read_chat_streak, record_song_exchange

        a, b = (UUID(self.users[key]["id"]) for key in ("a", "b"))

        def at(day, hour, minute=0):
            return datetime(2026, 9, day, hour, minute, tzinfo=UTC)

        with psycopg.connect(fixtures.TEST_PG_URL, row_factory=dict_row) as db, db.cursor() as cursor:
            record_song_exchange(cursor, a, b, at(1, 20, 59))
            before_midnight = read_chat_streak(cursor, a, b, at(1, 20, 59))
            self.assertEqual(before_midnight.seconds_until_reset, 60)
            self.assertTrue(before_midnight.viewer_sent_today)
            record_song_exchange(cursor, b, a, at(1, 21))
            after_midnight = read_chat_streak(cursor, a, b, at(1, 21))
            self.assertEqual(after_midnight.current_streak, 0)
            self.assertFalse(after_midnight.viewer_sent_today)
            self.assertTrue(after_midnight.peer_sent_today)

            record_song_exchange(cursor, a, b, at(2, 10))
            record_song_exchange(cursor, a, b, at(3, 10))
            record_song_exchange(cursor, b, a, at(3, 11))
            self.assertEqual(read_chat_streak(cursor, a, b, at(4, 10)).current_streak, 2)
            expired = read_chat_streak(cursor, a, b, at(4, 21))
            self.assertEqual((expired.current_streak, expired.longest_streak), (0, 2))

            record_song_exchange(cursor, a, b, at(5, 10))
            record_song_exchange(cursor, b, a, at(5, 11))
            restarted = read_chat_streak(cursor, a, b, at(5, 12))
            self.assertEqual((restarted.current_streak, restarted.longest_streak), (1, 2))

    def test_streak_migration_backfills_existing_song_history(self):
        from alembic.migration import MigrationContext
        from alembic.operations import Operations
        from alembic.script import ScriptDirectory

        from app.database.session import engine

        self.follow("a", "b")
        self.follow("b", "a")
        with patch("app.controllers.message_controller.record_song_exchange"):
            messages = [
                ("a", self.draft("b"), datetime(2026, 9, 1, 20, 58, tzinfo=UTC)),
                ("b", self.draft("a"), datetime(2026, 9, 1, 20, 59, tzinfo=UTC)),
                ("a", self.draft("b"), datetime(2026, 9, 1, 21, 0, tzinfo=UTC)),
                ("b", self.text_draft("a", "hello"), datetime(2026, 9, 1, 21, 1, tzinfo=UTC)),
            ]
            for user, payload, _ in messages:
                self.assertEqual(self.api(user, "POST", "", json=payload).status_code, 200)
        with psycopg.connect(fixtures.TEST_PG_URL) as db:
            with db.cursor() as cursor:
                cursor.executemany(
                    "UPDATE song_messages SET sent_at = %s WHERE id = %s",
                    [(sent_at, payload["request_id"]) for _, payload, sent_at in messages],
                )

        migration = ScriptDirectory.from_config(fixtures.migration_config()).get_revision("a6c4b2e98d31")
        with engine.begin() as connection, Operations.context(MigrationContext.configure(connection)):
            migration.module.upgrade()

        with psycopg.connect(fixtures.TEST_PG_URL) as db:
            totals = db.execute("SELECT current_streak, longest_streak, last_completed_date FROM streaks").fetchone()
            self.assertEqual((totals[0], totals[1], totals[2].isoformat()), (1, 1, "2026-09-01"))
            self.assertEqual(db.execute("SELECT count(*) FROM daily_exchanges").fetchone()[0], 2)

    def test_mutual_follow_sends_directly_and_retry_reuses_message(self):
        self.follow("a", "b")
        self.follow("b", "a")
        draft = self.draft("b")
        with ThreadPoolExecutor(max_workers=3) as pool:
            responses = list(pool.map(lambda _: self.api("a", "POST", "", json=draft), range(3)))
        for response in responses:
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json(), {"id": draft["request_id"], "status": "sent"})
        self.spotify.assert_called_once_with("B" * 22)
        self.assertEqual(self.inbox("b", "/requests"), [])
        for user, peer in (("a", "b"), ("b", "a")):
            items = self.inbox(user, self.history_path(peer))
            self.assertEqual([item["id"] for item in items], [draft["request_id"]])
        self.assertEqual(self.api("c", "POST", "", json=draft).status_code, 409)

    def test_pending_is_private_and_acceptance_opens_bidirectional_history(self):
        self.follow("a", "b")
        draft = self.draft("b")
        request_id = draft["request_id"]
        decision = f"/requests/{request_id}"
        self.assertEqual(self.api("a", "POST", "", json=draft).json()["status"], "pending")
        self.assertEqual(self.api("a", "POST", "", json=draft).json()["status"], "pending")
        self.assertEqual(self.api("a", "POST", "", json=self.draft("b", "C")).status_code, 409)
        self.assertEqual(self.inbox("a", "/requests"), [])
        self.assertEqual(self.inbox("c", "/requests"), [])
        self.assertEqual(self.inbox("a", self.history_path("b")), [])
        self.assertEqual(self.inbox("b"), [])
        self.assertEqual([row["id"] for row in self.inbox("b", "/requests")], [request_id])
        payload = {"status": "accepted"}
        for user in ("a", "c"):
            self.assertEqual(self.api(user, "PATCH", decision, json=payload).status_code, 404)
        with ThreadPoolExecutor(max_workers=3) as pool:
            accepted = list(pool.map(lambda _: self.api("b", "PATCH", decision, json=payload), range(3)))
        self.assertEqual([response.status_code for response in accepted], [200, 200, 200])
        self.assertEqual(self.api("a", "POST", "", json=draft).json()["status"], "accepted")
        self.assertEqual(self.inbox("b", "/requests"), [])
        self.assertEqual([row["id"] for row in self.inbox("b", self.history_path("a"))], [request_id])
        answer = self.api("b", "POST", "", json=self.draft("a", "C"))
        self.assertEqual(answer.json()["status"], "sent")
        self.assertEqual([row["track"]["title"] for row in self.inbox("a", self.history_path("b"))], ["Track C", "Track B"])

    def test_rejection_never_creates_a_message(self):
        draft = self.draft("b")
        self.assertEqual(self.api("a", "POST", "", json=draft).json()["status"], "pending")
        path = f"/requests/{draft['request_id']}"
        for _ in range(2):
            self.assertEqual(self.api("b", "PATCH", path, json={"status": "rejected"}).json()["status"], "rejected")
        self.assertEqual(self.api("b", "PATCH", path, json={"status": "accepted"}).status_code, 409)
        self.assertEqual(self.api("a", "POST", "", json=draft).json()["status"], "rejected")
        self.assertEqual(self.inbox("b", self.history_path("a")), [])
        self.assertEqual(self.inbox("b"), [])

    def test_concurrent_distinct_requests_only_add_one_pending(self):
        drafts = [self.draft("b") for _ in range(4)]
        with ThreadPoolExecutor(max_workers=4) as pool:
            responses = list(pool.map(lambda draft: self.api("a", "POST", "", json=draft), drafts))
        self.assertEqual(sorted(response.status_code for response in responses), [200, 409, 409, 409])
        self.assertEqual(len(self.inbox("b", "/requests")), 1)

    def test_song_request_notifications_and_pending_count_follow_request_lifecycle(self):
        def notifications(user, path="", method="GET"):
            return self.client.request(method, f"/notifications{path}", headers=self.users[user]["headers"])

        def pending(user):
            response = self.api(user, "GET", "/requests/count")
            self.assertEqual(response.status_code, 200, response.text)
            return response.json()["count"]

        first, second = self.draft("b"), self.draft("b", "C")
        for user, draft in (("a", first), ("a", first), ("c", second)):
            self.assertEqual(self.api(user, "POST", "", json=draft).json()["status"], "pending")
        self.assertEqual([pending(user) for user in ("a", "b", "c")], [0, 2, 0])
        rows = notifications("b").json()["items"]
        self.assertEqual([row["type"] for row in rows], ["song_request", "song_request"])
        self.assertEqual({row["actor_id"] for row in rows}, {self.users["a"]["id"], self.users["c"]["id"]})
        self.assertEqual(notifications("a").json()["items"], [])
        self.assertEqual(notifications("b", "/unread-count").json()["count"], 2)
        first_notification = next(row for row in rows if row["actor_id"] == self.users["a"]["id"])
        self.assertEqual(notifications("b", f"/{first_notification['id']}/read", "PATCH").status_code, 204)
        self.assertEqual(pending("b"), 2)
        self.assertEqual(notifications("b", "/unread-count").json()["count"], 1)

        for draft, status, remaining in ((second, "rejected", 1), (first, "accepted", 0)):
            response = self.api("b", "PATCH", f"/requests/{draft['request_id']}", json={"status": status})
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(pending("b"), remaining)
        self.assertEqual(notifications("b", "/unread-count").json()["count"], 0)
        self.assertEqual(self.api("a", "POST", "", json=self.draft("b")).json()["status"], "sent")
        self.assertEqual([row["type"] for row in notifications("b").json()["items"]], [
            "song_request", "song_request",
        ])

    def test_direct_song_notification_and_unread_count_use_a_private_read_boundary(self):
        self.follow("a", "b")
        self.follow("b", "a")
        first, last = self.draft("b"), self.draft("b", "C")
        for draft in (first, first, last):
            self.assertEqual(self.api("a", "POST", "", json=draft).json()["status"], "sent")
        self.assertEqual(self.api("b", "GET", "/counts").json(), {
            "pending_requests": 0, "unread_messages": 2, "unread_conversations": 1,
        })
        self.assertEqual(self.api("a", "GET", "/counts").json()["unread_messages"], 0)
        self.assertEqual(self.inbox("b")[0]["unread_count"], 2)
        self.assertEqual(self.inbox("a")[0]["unread_count"], 0)

        headers = self.users["b"]["headers"]
        def unread_notifications():
            rows = self.client.get("/notifications", headers=headers).json()["items"]
            return [row["type"] for row in rows if row["read_at"] is None and row["type"] == "conversation_started"]

        self.assertEqual(unread_notifications(), ["conversation_started"])
        first_boundary = {"through": first["request_id"]}
        self.assertEqual(self.api("c", "PATCH", self.history_path("a") + "/read", json=first_boundary).status_code, 404)
        self.assertEqual(self.api("a", "PATCH", self.history_path("b") + "/read", json=first_boundary).status_code, 204)
        read_path = self.history_path("a") + "/read"
        self.assertEqual(self.api("b", "GET", self.history_path("a")).status_code, 200)
        self.assertEqual(self.api("b", "GET", "/counts").json()["unread_messages"], 2)
        for _ in range(2):
            self.assertEqual(self.api("b", "PATCH", read_path, json=first_boundary).status_code, 204)
        self.assertEqual(self.inbox("b")[0]["unread_count"], 1)
        self.assertEqual(unread_notifications(), [])
        self.assertEqual(self.api("b", "PATCH", read_path, json={"through": last["request_id"]}).status_code, 204)
        self.assertEqual(self.api("b", "GET", "/counts").json()["unread_messages"], 0)
        self.assertEqual(self.api("b", "GET", "/counts").json()["unread_conversations"], 0)
        self.assertEqual(self.inbox("b")[0]["unread_count"], 0)
        self.assertEqual(unread_notifications(), [])

    def test_text_request_and_song_share_one_paginated_history(self):
        text = self.text_draft("b", "  Selam!\nBir şarkı önerir misin?  ")
        request_id = text["request_id"]
        for _ in range(2):
            self.assertEqual(self.api("a", "POST", "", json=text).json()["status"], "pending")
        self.spotify.assert_not_called()
        changed = {**text, "text_content": "Başka metin"}
        self.assertEqual(self.api("a", "POST", "", json=changed).status_code, 409)
        song = {**self.draft("b"), "request_id": request_id}
        self.assertEqual(self.api("a", "POST", "", json=song).status_code, 409)
        self.assertEqual(self.inbox("c", "/requests"), [])
        [pending] = self.inbox("b", "/requests")
        self.assertEqual(pending["message_type"], "text")
        self.assertEqual(pending["text_content"], text["text_content"].strip())
        with psycopg.connect(fixtures.TEST_PG_URL) as db:
            stored = db.execute("SELECT text_content FROM song_message_requests WHERE id = %s", (request_id,)).fetchone()[0]
        self.assertNotIn("Selam!", stored)
        self.assertTrue(stored.startswith("gAAAA"))
        self.assertIsNone(pending["track"])
        decision = f"/requests/{request_id}"
        self.assertEqual(self.api("c", "PATCH", decision, json={"status": "accepted"}).status_code, 404)
        for _ in range(2):
            self.assertEqual(self.api("b", "PATCH", decision, json={"status": "accepted"}).status_code, 200)
        self.assertEqual(self.api("a", "POST", "", json=text).json()["status"], "accepted")
        [conversation] = self.inbox("b")
        self.assertEqual(conversation["last_message"]["text_content"], text["text_content"].strip())
        with psycopg.connect(fixtures.TEST_PG_URL) as db:
            stored = db.execute("SELECT text_content FROM song_messages WHERE id = %s", (request_id,)).fetchone()[0]
        self.assertNotIn("Selam!", stored)
        self.assertEqual(conversation["unread_count"], 0)
        answer = self.draft("a")
        self.assertEqual(self.api("b", "POST", "", json=answer).json()["status"], "sent")
        history = self.history_path("b")
        first_page = self.api("a", "GET", history + "?limit=1").json()
        self.assertEqual(first_page["items"][0]["message_type"], "song")
        self.assertEqual(first_page["items"][0]["track"]["title"], "Track B")
        self.assertIsNone(first_page["items"][0]["text_content"])
        second_page = self.inbox("a", history + f"?before={first_page['next_before']}")
        self.assertEqual([(item["id"], item["message_type"]) for item in second_page], [(request_id, "text")])
        self.assertEqual(self.inbox("c", history), [])

    def test_encryption_migration_converts_existing_plaintext(self):
        command.downgrade(fixtures.migration_config(), "f51bb8c9140a")
        message_id, request_id = uuid4(), uuid4()
        sender, receiver = (self.users[name]["id"] for name in ("a", "b"))
        with psycopg.connect(fixtures.TEST_PG_URL) as db:
            db.execute(
                "INSERT INTO song_messages (id, sender_id, receiver_id, message_type, text_content) "
                "VALUES (%s, %s, %s, 'text', %s)",
                (message_id, sender, receiver, "Eski sohbet metni"),
            )
            db.execute(
                "INSERT INTO song_message_requests (id, sender_id, receiver_id, message_type, text_content) "
                "VALUES (%s, %s, %s, 'text', %s)",
                (request_id, sender, receiver, "Eski istek metni"),
            )
        command.upgrade(fixtures.migration_config(), "head")
        with psycopg.connect(fixtures.TEST_PG_URL) as db:
            for table, record_id, plaintext in (
                ("song_messages", message_id, "Eski sohbet metni"),
                ("song_message_requests", request_id, "Eski istek metni"),
            ):
                stored = db.execute(
                    sql.SQL("SELECT text_content FROM {} WHERE id = %s").format(sql.Identifier(table)),
                    (record_id,),
                ).fetchone()[0]
                self.assertNotEqual(stored, plaintext)
                self.assertTrue(stored.startswith("gAAAA"))
        self.assertEqual(self.api("a", "GET", self.history_path("b")).json()["items"][0]["text_content"], "Eski sohbet metni")

    def test_concurrent_text_and_song_notify_only_once_for_a_new_conversation(self):
        self.follow("a", "b")
        self.follow("b", "a")
        text, song = self.text_draft("b", "Merhaba!"), self.draft("b")
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda draft: self.api("a", "POST", "", json=draft), (text, song)))
        self.assertEqual([response.json()["status"] for response in results], ["sent", "sent"])
        self.assertEqual(self.api("a", "POST", "", json=text).json()["status"], "sent")
        self.assertEqual(self.inbox("b")[0]["unread_count"], 2)
        rows = self.client.get("/notifications", headers=self.users["b"]["headers"]).json()["items"]
        self.assertEqual(sum(row["type"] == "conversation_started" for row in rows), 1)
        self.assertFalse(any(row["type"] == "song_message" for row in rows))

    def test_badge_counts_each_unread_conversation_once(self):
        for peer in ("a", "c"):
            self.follow(peer, "b")
            self.follow("b", peer)
        drafts = [self.draft("b")] + [self.text_draft("b", f"Mesaj {i}") for i in range(4)]
        for draft in drafts:
            self.assertEqual(self.api("a", "POST", "", json=draft).json()["status"], "sent")
        self.assertEqual(self.api("b", "GET", "/counts").json()["unread_conversations"], 1)
        self.assertEqual(self.api("c", "POST", "", json=self.text_draft("b", "Başka sohbet")).json()["status"], "sent")
        self.assertEqual(self.api("b", "GET", "/counts").json(), {
            "pending_requests": 0, "unread_messages": 6, "unread_conversations": 2,
        })
        self.assertEqual(self.api(
            "b", "PATCH", self.history_path("a") + "/read", json={"through": drafts[-1]["request_id"]},
        ).status_code, 204)
        self.assertEqual(self.api("b", "GET", "/counts").json(), {
            "pending_requests": 0, "unread_messages": 1, "unread_conversations": 1,
        })

    def test_invalid_content_is_rejected_by_api_and_database(self):
        for draft in (
            self.text_draft("b", " \t\n"),
            self.text_draft("b", "a" * 2001),
            self.text_draft("b", "a\x00b"),
            {**self.text_draft("b", "Merhaba"), "spotify_track_id": "B" * 22},
            {**self.draft("b"), "text_content": "Merhaba"},
        ):
            self.assertEqual(self.api("a", "POST", "", json=draft).status_code, 422)
        self.assertEqual(self.inbox("b", "/requests"), [])
        self.spotify.assert_not_called()
        for table in ("song_messages", "song_message_requests"):
            for message_type, content in (("text", None), ("text", " \n\t"), ("song", "Merhaba"), ("song", None)):
                with self.subTest(table=table, message_type=message_type, content=content):
                    with self.assertRaises(psycopg.errors.CheckViolation):
                        with psycopg.connect(fixtures.TEST_PG_URL) as db:
                            db.execute(
                                sql.SQL("""
                                    INSERT INTO {} (id, sender_id, receiver_id, message_type, text_content)
                                    VALUES (%s, %s, %s, %s, %s)
                                """).format(sql.Identifier(table)),
                                (uuid4(), self.users["a"]["id"], self.users["b"]["id"], message_type, content),
                            )

    def test_recency_history_cursor_and_cross_pair_access(self):
        for peer in ("b", "c"):
            self.follow("a", peer)
            self.follow(peer, "a")
        first, middle, latest = self.draft("b", "B"), self.draft("c", "C"), self.draft("b", "D")
        for draft in (first, middle, latest):
            self.assertEqual(self.api("a", "POST", "", json=draft).status_code, 200)
        self.assertEqual([row["peer"]["id"] for row in self.inbox("a")], [self.users["b"]["id"], self.users["c"]["id"]])
        page = self.api("b", "GET", self.history_path("a") + "?limit=1").json()
        self.assertEqual(page["next_before"], latest["request_id"])
        tail = self.api("b", "GET", self.history_path("a") + f"?limit=1&before={page['next_before']}").json()
        self.assertEqual(tail["items"][0]["id"], first["request_id"])
        self.assertIsNone(tail["next_before"])
        self.assertEqual(self.api("c", "GET", self.history_path("a") + f"?before={page['next_before']}").status_code, 404)
        self.assertEqual(self.inbox("c", self.history_path("b")), [])

    def test_auth_validation_and_unavailable_track(self):
        draft = self.draft("b", "Z")
        for method, path, extras in (
            ("GET", "", {}), ("GET", "/requests", {}), ("GET", "/requests/count", {}), ("GET", "/counts", {}),
            ("GET", self.history_path("b"), {}),
            ("PATCH", self.history_path("b") + "/read", {"json": {"through": str(uuid4())}}),
            ("POST", "", {"json": draft}), ("PATCH", f"/requests/{uuid4()}", {"json": {"status": "accepted"}}),
        ):
            self.assertEqual(self.client.request(method, f"/messages{path}", **extras).status_code, 401)
        self.assertEqual(self.api("a", "POST", "", json=self.draft("a")).status_code, 422)
        self.assertEqual(self.api("a", "GET", "/with/bad").status_code, 422)
        self.assertEqual(self.api("a", "GET", "?limit=51").status_code, 422)
        self.assertEqual(self.api("a", "POST", "", json=draft).status_code, 404)
        self.assertEqual(self.inbox("b", "/requests"), [])
        self.assertEqual(self.inbox("b"), [])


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
        with psycopg.connect(fixtures.ADMIN_URL, autocommit=True) as admin:
            admin.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(fixtures.DB_NAME)))
    raise SystemExit(0 if result.wasSuccessful() else 1)
