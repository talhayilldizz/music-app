"""Profile URL parsing checks; no database or real Spotify requests."""
import unittest

from app.services.spotify.profile import SpotifyIdentity, normalize_spotify_profile_url


class SpotifyProfileTests(unittest.TestCase):
    def test_public_url_is_distinct_from_account_linking_id(self):
        identity = SpotifyIdentity.model_validate({
            "account_id": "immutable-account",
            "external_urls": {"spotify": "https://open.spotify.com/user/public-user?si=share"},
        })
        self.assertEqual(identity.account_id, "immutable-account")
        self.assertEqual(identity.profile_url, "https://open.spotify.com/user/public-user")

    def test_absent_url_does_not_invent_a_profile_from_account_id(self):
        for external_urls in (None, {}, {"spotify": None}):
            identity = SpotifyIdentity(account_id="immutable-account", external_urls=external_urls)
            self.assertIsNone(identity.profile_url)

    def test_only_spotify_user_profile_urls_are_accepted(self):
        for value in (
            None, "", "javascript:alert(1)",
            "https://open.spotify.com.attacker.test/user/example",
            "https://open.spotify.com@attacker.test/user/example",
            "https://user:password@open.spotify.com/user/example",
            "http://open.spotify.com/user/example",
            "https://open.spotify.com/artist/example",
            "https://open.spotify.com/user/",
            "https://open.spotify.com/user/example/extra",
        ):
            with self.subTest(value=value):
                self.assertIsNone(normalize_spotify_profile_url(value))


if __name__ == "__main__":
    unittest.main()
