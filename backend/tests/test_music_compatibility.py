import unittest

from app.schemas.music_profile_schema import GenreScores
from app.services.music_compatibility import calculate_music_compatibility


class MusicCompatibilityTests(unittest.TestCase):
    def scores(self, value):
        return GenreScores(**{genre: value for genre in GenreScores.model_fields})

    def test_identical_profiles_and_opposite_profiles(self):
        self.assertEqual(calculate_music_compatibility(self.scores(5), self.scores(5)), 100)
        self.assertEqual(calculate_music_compatibility(self.scores(0), self.scores(10)), 0)

    def test_mean_absolute_difference_and_symmetry(self):
        first = self.scores(6)
        second = self.scores(8)
        self.assertEqual(calculate_music_compatibility(first, second), 80)
        self.assertEqual(calculate_music_compatibility(second, first), 80)

    def test_each_genre_contributes_equally(self):
        first = self.scores(0)
        second = self.scores(0)
        second.pop = 7
        self.assertEqual(calculate_music_compatibility(first, second), 90)


if __name__ == "__main__":
    unittest.main()
