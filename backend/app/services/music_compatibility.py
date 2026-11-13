from app.schemas.music_profile_schema import GenreScores


def calculate_music_compatibility(first: GenreScores, second: GenreScores) -> int:
    """Yedi türün ortalama mutlak farkını 0–100 uyum puanına çevirir."""
    first_scores = first.model_dump()
    second_scores = second.model_dump()
    total_difference = sum(
        abs(score - second_scores[genre])
        for genre, score in first_scores.items()
    )
    return round(100 - 10 * total_difference / len(first_scores))
