"""Spotify transport checks. No database or real Spotify requests."""

import unittest
from unittest.mock import patch
import httpx
from fastapi import HTTPException
from app.services.spotify import catalog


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


if __name__ == "__main__":
    unittest.main()
