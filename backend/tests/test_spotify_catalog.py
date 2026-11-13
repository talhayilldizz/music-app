"""Spotify transport checks. No database or real Spotify requests."""

import unittest
from unittest.mock import patch
import httpx
from fastapi import HTTPException
from app.services.spotify import catalog
from app.services.spotify import top_items


class CatalogTests(unittest.TestCase):
    def setUp(self):
        token = patch.object(catalog, "access_token", return_value="test-access")
        token.start()
        self.addCleanup(token.stop)

    def test_transport_statuses(self):
        for status, expected in (
            (401, 503),
            (403, 503),
            (404, 404),
            (429, 429),
            (500, 502),
        ):
            with self.subTest(status=status), patch(
                "httpx.Client.get",
                return_value=httpx.Response(status, headers={"Retry-After": "12"}),
            ):
                with self.assertRaises(HTTPException) as raised:
                    catalog.spotify_get("search", {})
                self.assertEqual(raised.exception.status_code, expected)
                if status == 429:
                    self.assertEqual(raised.exception.headers["Retry-After"], "12")

    def test_unauthorized_refresh_once(self):
        with patch(
            "httpx.Client.get",
            side_effect=[httpx.Response(401), httpx.Response(200, json={"ok": True})],
        ) as get:
            self.assertEqual(catalog.spotify_get("search", {}), {"ok": True})
            self.assertEqual(get.call_count, 2)
            catalog.access_token.assert_called_with(force=True)

    def test_network_and_malformed(self):
        with patch(
            "httpx.Client.get", side_effect=httpx.ConnectError("offline")
        ), self.assertRaises(HTTPException) as raised:
            catalog.spotify_get("search", {})
        self.assertEqual(raised.exception.status_code, 502)
        for response in (httpx.Response(200, text="bad"), httpx.Response(200, json=[])):
            with patch("httpx.Client.get", return_value=response), self.assertRaises(
                HTTPException
            ) as raised:
                catalog.spotify_get("search", {})
            self.assertEqual(raised.exception.status_code, 502)

    def test_unavailable_and_empty_search(self):
        with patch.object(
            catalog,
            "spotify_get",
            return_value={
                "tracks": {"items": [None, {"is_playable": False}], "next": "next"}
            },
        ):
            result = catalog.search_tracks("test", 10, 0)
            self.assertEqual(result.items, [])
            self.assertEqual(result.next_offset, 2)
        with patch.object(
            catalog, "spotify_get", return_value={"tracks": {"items": [], "next": None}}
        ):
            self.assertIsNone(catalog.search_tracks("test", 10, 0).next_offset)

    def test_relinked_track_identity(self):
        data = {
            "id": "B" * 22,
            "name": "Song",
            "artists": [{"id": "C" * 22, "name": "Artist"}],
            "album": {"images": []},
        }
        with patch.object(catalog, "spotify_get", return_value=data):
            self.assertEqual(catalog.get_track("A" * 22).id, "A" * 22)

    def test_top_catalog_keeps_ids_and_legacy_name_response(self):
        artist = {"id": "A" * 22, "name": "Artist"}
        track = {"id": "T" * 22, "name": "Song", "artists": [artist], "album": {"images": []}}
        with patch.object(top_items, "_get_top_items", side_effect=[[artist, artist], [track, track]]):
            artists, tracks = top_items.get_top_catalog_items("test-token")
        self.assertEqual([item.id for item in artists], [artist["id"]])
        self.assertEqual([item.id for item in tracks], [track["id"]])
        self.assertEqual(tracks[0].artists[0].id, artist["id"])
        with patch.object(top_items, "_get_top_items", return_value=[artist]):
            self.assertEqual(top_items.get_top_items("test-token", "artists"), ["Artist"])

    def test_top_catalog_skips_unavailable_tracks(self):
        with patch.object(top_items, "_get_top_items", side_effect=[[], [{"is_playable": False}]]):
            self.assertEqual(top_items.get_top_catalog_items("test-token"), ([], []))


if __name__ == "__main__":
    unittest.main()
