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
        cls.accounts = [cls.create_account() for _ in range(2)]

    @classmethod
    def create_account(cls):
        name = "posts_" + uuid4().hex[:12]
        credentials = {"email": name + "@example.com", "password": "Test password 12345!"}
        assert cls.client.post("/auth/register", json={"username": name, **credentials}).status_code == 201
        login = cls.client.post("/auth/login", json=credentials)
        headers = {"Authorization": "Bearer " + login.json()["access_token"]}
        return cls.client.get("/auth/me", headers=headers).json()["id"], headers

    def setUp(self):
        with psycopg.connect(TEST_URL) as connection:
            connection.execute("DELETE FROM notifications")
            connection.execute("DELETE FROM auth_rate_limits")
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


    def test_notification_opens_exact_post_and_is_removed_with_it(self):
        first = self.publish(caption="First target").json()
        second = self.publish(caption="Second target").json()
        target = second["id"]
        path = f"/posts/{target}"
        other_path = f"/posts/{first['id']}"
        count_path = "/notifications/unread-count"
        self.assertEqual(self.client.get(path).status_code, 401)
        self.assertEqual(self.client.get("/posts/not-a-uuid", headers=self.auth).status_code, 422)
        self.assertEqual(self.client.get(f"/posts/{uuid4()}", headers=self.auth).status_code, 404)
        self.assertEqual(self.client.put(path + "/like", headers=self.other).status_code, 200)
        self.assertEqual(self.client.put(other_path + "/like", headers=self.other).status_code, 200)
        comment_id = str(uuid4())
        payload = {"request_id": comment_id, "content": "Target comment"}
        for _ in range(2):
            self.assertEqual(self.client.post(path + "/comments", headers=self.other, json=payload).status_code, 201)
        response = self.client.get("/notifications", headers=self.auth)
        self.assertEqual(response.status_code, 200, response.text)
        notifications = [
            n for n in response.json()["items"]
            if n["post_id"] == target
        ]
        self.assertEqual({n["type"] for n in notifications}, {"post_like", "post_comment"})
        self.assertEqual(len(notifications), 2)
        for item in notifications:
            self.assertEqual(item["actor_id"], self.b)
            opened = self.client.get(f"/posts/{item['post_id']}", headers=self.auth)
            self.assertEqual(opened.status_code, 200, opened.text)
            self.assertEqual(opened.json()["id"], target)
            self.assertEqual(opened.json()["caption"], "Second target")
        comment_notification = next(item for item in notifications if item["type"] == "post_comment")
        comment_read_path = f"/notifications/{comment_notification['id']}/read"
        self.assertEqual(self.client.patch(comment_read_path, headers=self.auth).status_code, 204)
        self.assertEqual(self.client.get(count_path, headers=self.auth).json(), {"count": 2})
        comments = self.client.get(path + "/comments", headers=self.auth)
        self.assertEqual(comments.status_code, 200)
        self.assertIn(comment_id, [c["id"] for c in comments.json()["items"]])
        # Deleting a comment keeps the notification's post navigation intact.
        self.assertEqual(self.client.delete(
            path + f"/comments/{comment_id}", headers=self.other
        ).status_code, 200)
        items = self.client.get("/notifications", headers=self.auth).json()["items"]
        retained_comment = next(item for item in items if item["id"] == comment_notification["id"])
        self.assertEqual(retained_comment["post_id"], target)
        self.assertIsNotNone(retained_comment["read_at"])
        self.assertEqual(self.client.delete(path, headers=self.auth).status_code, 204)
        self.assertEqual(self.client.get(path, headers=self.auth).status_code, 404)
        items = self.client.get("/notifications", headers=self.auth).json()["items"]
        self.assertEqual([(item["post_id"], item["type"]) for item in items], [(first["id"], "post_like")])
        self.assertEqual(self.client.get(count_path, headers=self.auth).json(), {"count": 1})
        self.assertEqual(self.client.patch(comment_read_path, headers=self.auth).status_code, 404)
        self.assertEqual(self.client.get(other_path, headers=self.auth).status_code, 200)


    def test_legacy_comment_notification_backfill(self):
        from alembic import command
        from alembic.config import Config

        post = self.publish().json()
        comment = self.client.post(f"/posts/{post['id']}/comments",
            headers=self.other, json={"content": "Legacy comment"}).json()["comment"]
        self.client.put(f"/posts/{post['id']}/like", headers=self.other)
        config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
        command.downgrade(config, "d4e8c21f9a70")
        try:
            command.upgrade(config, "head")
        finally:
            command.upgrade(config, "head")
        items = self.client.get("/notifications", headers=self.auth).json()["items"]
        by_type = {item["type"]: item for item in items}
        self.assertEqual(by_type["post_comment"]["post_id"], post["id"])
        self.assertIsNone(by_type["post_like"]["post_id"])
        comments = self.client.get(f"/posts/{post['id']}/comments", headers=self.auth).json()
        self.assertIn(comment["id"], [row["id"] for row in comments["items"]])
        self.assertEqual(self.client.delete(f"/posts/{post['id']}", headers=self.auth).status_code, 204)
        self.assertEqual(self.client.get("/notifications", headers=self.auth).json()["items"], [by_type["post_like"]])


    def test_for_you_combines_music_compatibility_and_popularity(self):
        c, c_headers = self.create_account()
        with psycopg.connect(TEST_URL) as conn:
            conn.execute("DELETE FROM comments")
            conn.execute("DELETE FROM post_likes")
            conn.execute("DELETE FROM posts")
            conn.execute("DELETE FROM music_profiles WHERE user_id IN (%s, %s, %s)", (self.a, self.b, c))

        def cleanup():
            with psycopg.connect(TEST_URL) as conn:
                conn.execute("DELETE FROM comments")
                conn.execute("DELETE FROM post_likes")
                conn.execute("DELETE FROM posts")
                conn.execute("DELETE FROM music_profiles WHERE user_id IN (%s, %s, %s)", (self.a, self.b, c))
        self.addCleanup(cleanup)

        def post(headers):
            response = self.client.post("/posts", headers=headers, json={
                "request_id": str(uuid4()), "spotify_track_id": TRACK,
            })
            self.assertEqual(response.status_code, 201, response.text)
            return response.json()["id"]

        match_id, popular_id = post(self.other), post(c_headers)
        with psycopg.connect(TEST_URL) as conn:
            for user_id, score in ((self.a, 10), (self.b, 10), (c, 0)):
                conn.execute(
                    """INSERT INTO music_profiles (
                        user_id, hip_hop, pop, rock, trap, drill, alternative_rock, rb,
                        analysis_comment, analyzed_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'Test', now())""",
                    (user_id, *([score] * 7)),
                )
            conn.execute("INSERT INTO post_likes (post_id, user_id) VALUES (%s, %s)", (popular_id, self.a))

        path = "/posts/feed?tab=for-you"
        self.assertEqual(self.client.get(path, headers=self.auth).json()["items"][0]["id"], match_id)
        with psycopg.connect(TEST_URL) as conn:
            conn.execute("INSERT INTO comments (post_id, user_id, content) VALUES (%s, %s, 'Nice')", (popular_id, self.a))
        self.assertEqual(self.client.get(path, headers=self.auth).json()["items"][0]["id"], popular_id)
        with psycopg.connect(TEST_URL) as conn:
            conn.execute("DELETE FROM music_profiles WHERE user_id = %s", (self.a,))
        self.assertEqual(self.client.get(path, headers=self.auth).json()["items"][0]["id"], popular_id)

    def test_home_feed_filters_ranking_and_pagination(self):
        author_avatar = "https://example.com/author-avatar.png"
        self.assertEqual(self.client.get("/posts/feed").status_code, 401)
        for query in ("tab=invalid", "limit=0", "offset=-1"):
            self.assertEqual(self.client.get("/posts/feed?" + query, headers=self.auth).status_code, 422)
        with psycopg.connect(TEST_URL) as conn:
            conn.execute("DELETE FROM follows WHERE follower_id = %s", (self.a,))
            conn.execute("DELETE FROM comments")
            conn.execute("DELETE FROM post_likes")
            conn.execute("DELETE FROM posts")
            conn.execute("UPDATE users SET profile_image_url = %s WHERE id = %s", (author_avatar, self.b))
        own = self.publish().json()
        self.assertIsNone(own["profile_image_url"])
        ids = []
        for _ in range(3):
            response = self.client.post("/posts", headers=self.other, json={
                "request_id": str(uuid4()), "spotify_track_id": TRACK,
            })
            self.assertEqual(response.status_code, 201, response.text)
            ids.append(response.json()["id"])
        with psycopg.connect(TEST_URL) as conn:
            for post_id, hours in zip(ids, (1, 3, 240)):
                conn.execute(
                    "UPDATE posts SET created_at = now() - %s * interval '1 hour' WHERE id = %s",
                    (hours, post_id),
                )
            # A comment moves the older, otherwise equally liked post above the fresh one.
            conn.execute("INSERT INTO post_likes(post_id,user_id) VALUES (%s,%s)", (ids[1],self.a))
            conn.execute("INSERT INTO comments(post_id,user_id,content) VALUES (%s,%s,'hello')", (ids[1],self.a))
        # The very old post loses rank through age despite engagement.
        following = self.client.get("/posts/feed?tab=following", headers=self.auth).json()
        self.assertEqual(following["items"], [])
        page = self.client.get("/posts/feed?tab=for-you&limit=1", headers=self.auth)
        self.assertEqual(page.status_code, 200, page.text)
        self.assertEqual(page.json()["items"][0]["id"], ids[1])
        self.assertEqual(page.json()["items"][0]["profile_image_url"], author_avatar)
        self.assertEqual(page.json()["total"], 3)
        self.assertEqual(page.json()["next_offset"], 1)
        second = self.client.get("/posts/feed?tab=for-you&limit=1&offset=1", headers=self.auth).json()
        self.assertEqual(second["items"][0]["id"], ids[0])
        self.assertTrue(page.json()["items"][0]["is_liked"])
        self.assertEqual(page.json()["items"][0]["comment_count"], 1)
        self.assertEqual(self.client.post(f"/users/{self.b}/follow", headers=self.auth).status_code, 204)
        followed = self.client.get("/posts/feed?tab=following&limit=2", headers=self.auth).json()
        self.assertEqual([p["id"] for p in followed["items"]], ids[:2])
        self.assertNotIn(own["id"], [p["id"] for p in followed["items"]])
        self.assertEqual(followed["next_offset"], 2)
        self.assertEqual(self.client.get("/posts/feed?tab=for-you", headers=self.auth).json()["items"], [])
        beyond = self.client.get("/posts/feed?tab=following&offset=100", headers=self.auth).json()
        self.assertEqual(beyond["total"], 3)
        self.assertIsNone(beyond["next_offset"])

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

    def test_fifth_post_awards_one_badge_and_deletion_keeps_it(self):
        user_id, headers = self.create_account()
        profile_path = f"/users/{user_id}"

        def submit(request_id):
            return self.client.post("/posts", headers=headers, json={
                "request_id": request_id, "spotify_track_id": TRACK,
            })

        ids = [str(uuid4()) for _ in range(5)]
        for request_id in ids[:3]:
            self.assertEqual(submit(request_id).status_code, 201)
        own_badges = self.client.get(profile_path, headers=headers).json()["badges"]
        self.assertEqual(len(own_badges), 3)
        self.assertTrue(all(badge["earned_at"] is None for badge in own_badges))
        self.assertEqual(self.client.get(profile_path, headers=self.other).json()["badges"], [])

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual([response.status_code for response in pool.map(submit, ids[3:])], [201, 201])
        self.assertEqual(submit(ids[4]).status_code, 201)
        earned = self.client.get(profile_path, headers=self.other).json()["badges"]
        self.assertEqual([badge["name"] for badge in earned], ["Plak Beşlisi"])
        self.assertTrue(earned[0]["earned_at"])
        self.assertTrue(earned[0]["icon_url"].endswith("/post_5.png"))
        self.assertEqual(self.client.delete(f"/posts/{ids[4]}", headers=headers).status_code, 204)
        self.assertEqual(self.client.get(profile_path, headers=self.other).json()["badges"], earned)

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

    def post_url(self):
        response = self.publish()
        self.assertEqual(response.status_code, 201, response.text)
        post = response.json()
        self.assert_engagement(post, 0, 0, False)
        return f"/posts/{post['id']}"

    def assert_engagement(self, state, likes, comments, liked):
        self.assertEqual(
            (state["like_count"], state["comment_count"], state["is_liked"]),
            (likes, comments, liked),
        )

    def test_likes_are_idempotent_and_viewer_specific(self):
        url = self.post_url()
        like = url + "/like"
        self.assert_engagement(self.client.delete(like, headers=self.auth).json(), 0, 0, False)
        for _ in range(2):
            response = self.client.put(like, headers=self.other)
            self.assertEqual(response.status_code, 200)
            self.assert_engagement(response.json(), 1, 0, True)
        post_id = url.split("/")[-1]
        for headers, liked in ((self.auth, False), (self.other, True)):
            items = self.client.get(f"/users/{self.a}/posts", headers=headers).json()["items"]
            post = next(post for post in items if post["id"] == post_id)
            self.assert_engagement(post, 1, 0, liked)
        liked_posts = self.client.get("/posts/liked", headers=self.other)
        self.assertEqual(liked_posts.status_code, 200, liked_posts.text)
        self.assertIn(post_id, [post["id"] for post in liked_posts.json()["items"]])
        self.assert_engagement(self.client.put(like, headers=self.auth).json(), 2, 0, True)
        for _ in range(2):
            self.assert_engagement(self.client.delete(like, headers=self.other).json(), 1, 0, False)
        liked_posts = self.client.get("/posts/liked", headers=self.other)
        self.assertEqual(liked_posts.status_code, 200, liked_posts.text)
        self.assertNotIn(post_id, [post["id"] for post in liked_posts.json()["items"]])
        self.assert_engagement(self.client.delete(like, headers=self.auth).json(), 0, 0, False)

    def test_concurrent_likes_and_comments_with_same_key(self):
        url = self.post_url()
        body = {"content": "Bir kez", "request_id": str(uuid4())}
        with ThreadPoolExecutor(max_workers=4) as pool:
            likes = list(pool.map(lambda _: self.client.put(url + "/like", headers=self.auth), range(4)))
            comments = list(pool.map(
                lambda _: self.client.post(url + "/comments", headers=self.other, json=body),
                range(4),
            ))
        self.assertEqual([like.status_code for like in likes], [200] * 4)
        for like in likes:
            self.assert_engagement(like.json(), 1, 0, True)
        self.assertEqual([comment.status_code for comment in comments], [201] * 4)
        self.assertEqual({comment.json()["comment"]["id"] for comment in comments}, {body["request_id"]})
        for comment in comments:
            self.assert_engagement(comment.json()["engagement"], 1, 1, False)
        body["content"] = "Farklı yorum"
        self.assertEqual(self.client.post(url + "/comments", headers=self.other, json=body).status_code, 409)

    def test_comment_validation_safe_fields_and_ownership(self):
        comments = self.post_url() + "/comments"
        for invalid in ("", " 	 ", "x" * 501, "nul\x00"):
            response = self.client.post(comments, headers=self.other, json={"content": invalid})
            self.assertEqual(response.status_code, 422)
        self.assertEqual(self.client.post(
            comments, headers=self.other, json={"content": "hello", "user_id": self.a}
        ).status_code, 422)
        response = self.client.post(comments, headers=self.other, json={"content": "  İlk yorum  "})
        self.assertEqual(response.status_code, 201, response.text)
        comment = response.json()["comment"]
        self.assertEqual(comment["content"], "İlk yorum")
        self.assertEqual(comment["user_id"], self.b)
        self.assertEqual(set(comment), {"id", "user_id", "username", "profile_image_url", "content", "created_at"})
        endpoint = f"{comments}/{comment['id']}"
        self.assertEqual(self.client.delete(endpoint, headers=self.auth).status_code, 403)
        self.assertEqual(self.client.get(comments, headers=self.auth).json()["items"], [comment])
        result = self.client.delete(endpoint, headers=self.other)
        self.assertEqual(result.status_code, 200)
        self.assert_engagement(result.json(), 0, 0, False)
        self.assertEqual(self.client.delete(endpoint, headers=self.other).status_code, 404)
        self.assertEqual(self.client.get(comments, headers=self.auth).json()["items"], [])

    def test_comment_pagination_counts_and_post_deletion(self):
        url = self.post_url()
        post_id = url.split("/")[-1]
        path = url + "/comments"
        self.assertEqual(self.client.put(url + "/like", headers=self.auth).status_code, 200)
        self.assertEqual(self.client.put(url + "/like", headers=self.other).status_code, 200)
        ids = []
        for content in ("ilk", "ikinci", "üçüncü"):
            result = self.client.post(path, headers=self.other, json={"content": content})
            self.assertEqual(result.status_code, 201, result.text)
            ids.append(result.json()["comment"]["id"])
        with psycopg.connect(TEST_URL) as db:
            db.execute("UPDATE comments SET created_at = '2026-01-01T00:00:00Z' WHERE post_id = %s", (post_id,))
        first = self.client.get(path + "?limit=2", headers=self.auth).json()
        second = self.client.get(path + f"?limit=2&offset={first['next_offset']}", headers=self.auth).json()
        self.assertEqual(first["next_offset"], 2)
        self.assertIsNone(second["next_offset"])
        self.assertEqual([item["id"] for item in first["items"] + second["items"]], sorted(ids, reverse=True))
        self.assert_engagement(first["engagement"], 2, 3, True)
        for headers in (self.auth, self.other):
            notifications = self.client.get("/notifications", headers=headers)
            items = notifications.json()["items"]
            if headers == self.auth:
                self.assertEqual(len(items), 4)
                self.assertEqual({n["post_id"] for n in items}, {post_id})
            else:
                self.assertEqual(items, [])
        post = next(p for p in self.client.get(f"/users/{self.a}/posts", headers=self.other).json()["items"] if p["id"] == post_id)
        self.assert_engagement(post, 2, 3, True)
        self.assertEqual(self.client.delete(url, headers=self.auth).status_code, 204)
        self.assertEqual(self.client.get(path, headers=self.other).status_code, 404)
        with psycopg.connect(TEST_URL) as db:
            for table in ("post_likes", "comments"):
                self.assertEqual(db.execute(
                    sql.SQL("SELECT count(*) FROM {} WHERE post_id = %s").format(sql.Identifier(table)),
                    (post_id,),
                ).fetchone()[0], 0)

    def test_engagement_auth_missing_and_invalid_ids(self):
        for method, suffix, kwargs in (
            ("put", "/like", {}),
            ("delete", "/like", {}),
            ("get", "/comments", {}),
            ("post", "/comments", {"json": {"content": "Yorum"}}),
            ("delete", f"/comments/{uuid4()}", {}),
        ):
            call = getattr(self.client, method)
            path = f"/posts/{uuid4()}{suffix}"
            self.assertEqual(call(path, **kwargs).status_code, 401)
            self.assertEqual(call(path, headers=self.auth, **kwargs).status_code, 404)
            self.assertEqual(call(f"/posts/not-a-uuid{suffix}", headers=self.auth, **kwargs).status_code, 422)
        path = self.post_url() + "/comments"
        for query in ("limit=0", "limit=51", "offset=-1"):
            self.assertEqual(self.client.get(path + "?" + query, headers=self.auth).status_code, 422)
        self.assertEqual(self.client.delete(path + "/invalid", headers=self.auth).status_code, 422)
        self.assertEqual(self.client.delete(path + f"/{uuid4()}", headers=self.auth).status_code, 404)

    def test_web_can_send_like_preflight(self):
        response = self.client.options(f"/posts/{uuid4()}/like", headers={
            "Origin": "http://localhost:8081",
            "Access-Control-Request-Method": "PUT",
            "Access-Control-Request-Headers": "authorization",
        })
        self.assertEqual(response.status_code, 200)
        self.assertIn("PUT", response.headers["access-control-allow-methods"])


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
