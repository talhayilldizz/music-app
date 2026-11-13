from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, TypeAdapter, field_validator

from app.schemas.post_schema import CatalogArtist, CatalogTrack


class StrictPayload(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


PreferenceItem = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
PreferenceText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)
]
ShortText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)
]
GenreScore = Annotated[int, Field(ge=0, le=10)]
SpotifyCatalogId = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9]{22}$")]


class MusicPreferences(StrictPayload):
    favorite_songs: list[PreferenceItem] = Field(default_factory=list, max_length=15)
    favorite_artists: list[PreferenceItem] = Field(default_factory=list, max_length=15)
    favorite_genres: list[PreferenceItem] = Field(default_factory=list, max_length=15)
    notes: PreferenceText | None = None


class ManualMusicAnalysisRequest(StrictPayload):
    source: Literal["manual"]
    favorite_track_ids: list[SpotifyCatalogId] = Field(min_length=3, max_length=5)
    favorite_artist_ids: list[SpotifyCatalogId] = Field(min_length=3, max_length=5)

    @field_validator("favorite_track_ids", "favorite_artist_ids")
    @classmethod
    def unique_selections(cls, values: list[str]) -> list[str]:
        if len(values) != len(set(values)):
            raise ValueError("Aynı öğe birden fazla seçilemez.")
        return values


class SpotifyMusicAnalysisRequest(StrictPayload):
    source: Literal["spotify"]


MusicAnalysisRequest = Annotated[
    ManualMusicAnalysisRequest | SpotifyMusicAnalysisRequest,
    Field(discriminator="source"),
]


class GenreScores(StrictPayload):
    hip_hop: GenreScore
    pop: GenreScore
    rock: GenreScore
    trap: GenreScore
    drill: GenreScore
    alternative_rock: GenreScore
    rb: GenreScore


class MusicProfileContent(StrictPayload):
    scores: GenreScores
    comment: ShortText
    favorite_artists: list[CatalogArtist] = Field(default_factory=list)
    favorite_tracks: list[CatalogTrack] = Field(default_factory=list)


class MusicAnalysisCompleted(MusicProfileContent):
    status: Literal["completed"]


class MusicProfileRead(MusicProfileContent):
    analyzed_at: datetime


class MusicAnalysisNeedsMoreInfo(StrictPayload):
    status: Literal["needs_more_info"]
    question: ShortText


MusicAnalysisResult = Annotated[
    MusicAnalysisCompleted | MusicAnalysisNeedsMoreInfo,
    Field(discriminator="status"),
]

music_analysis_result_adapter = TypeAdapter(MusicAnalysisResult)
