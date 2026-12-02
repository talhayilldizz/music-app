from concurrent.futures import ThreadPoolExecutor
from uuid import UUID

from psycopg import Connection

from app.controllers.badge_controller import award_badges
from app.controllers.catalog_controller import TRACK_JSON, read_catalog, save_catalog
from app.controllers.spotify_controller import get_valid_access_token
from app.schemas.music_profile_schema import (
    GenreScores,
    MusicAnalysisCompleted,
    MusicAnalysisNeedsMoreInfo,
    MusicAnalysisRequest,
    MusicAnalysisResult,
    MusicPreferences,
    MusicProfileRead,
)
from app.services.music_analysis import analyze_music_preferences
from app.services.spotify.catalog import get_artist, get_track
from app.services.spotify.top_items import get_top_catalog_items


# Both own-profile and authorized public-profile queries use the same projection.
MUSIC_FAVORITES_SELECT = f"""
COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', a.spotify_artist_id, 'name', a.name) ORDER BY f.position)
    FROM music_profile_artists f JOIN artists a ON a.id = f.artist_id
    WHERE f.music_profile_id = mp.id
), '[]'::jsonb) AS favorite_artists,
COALESCE((
    SELECT jsonb_agg({TRACK_JSON} ORDER BY f.position)
    FROM music_profile_tracks f JOIN tracks t ON t.id = f.track_id
    WHERE f.music_profile_id = mp.id
), '[]'::jsonb) AS favorite_tracks
"""


def get_music_profile(connection: Connection, user_id: UUID) -> MusicProfileRead | None:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT hip_hop, pop, rock, trap, drill, alternative_rock, rb,
                   analysis_comment, analyzed_at, {MUSIC_FAVORITES_SELECT}
            FROM music_profiles mp
            WHERE user_id = %s
              AND analysis_comment IS NOT NULL
              AND analyzed_at IS NOT NULL
            """,
            (user_id,),
        )
        row = cursor.fetchone()

    if row is None:
        return None
    return MusicProfileRead(
        scores=GenreScores(**{genre: row[genre] for genre in GenreScores.model_fields}),
        comment=row["analysis_comment"],
        analyzed_at=row["analyzed_at"],
        favorite_artists=row["favorite_artists"],
        favorite_tracks=row["favorite_tracks"],
    )


def analyze_music_profile(
    connection: Connection,
    user_id: UUID,
    request: MusicAnalysisRequest,
) -> MusicAnalysisResult:
    if request.source == "spotify":
        token = get_valid_access_token(connection, user_id)
        artists, tracks = get_top_catalog_items(token)
        distinct_names = {item.name.casefold() for item in artists} | {item.title.casefold() for item in tracks}
        if len(distinct_names) < 3:
            return MusicAnalysisNeedsMoreInfo(
                status="needs_more_info",
                question="Spotify listelerinde analiz için yeterli veri yok. Favori sanatçı ve şarkılarını elle ekle.",
            )
    else:
        cached_artists, cached_tracks = read_catalog(
            connection, request.favorite_artist_ids, request.favorite_track_ids,
        )
        connection.commit()
        # Missing catalog entries are verified against Spotify, never client labels.
        with ThreadPoolExecutor(max_workers=4) as executor:
            artist_requests = {
                item_id: executor.submit(get_artist, item_id)
                for item_id in request.favorite_artist_ids if item_id not in cached_artists
            }
            track_requests = {
                item_id: executor.submit(get_track, item_id)
                for item_id in request.favorite_track_ids if item_id not in cached_tracks
            }
            cached_artists.update({item_id: future.result() for item_id, future in artist_requests.items()})
            cached_tracks.update({item_id: future.result() for item_id, future in track_requests.items()})
        artists = [cached_artists[item_id] for item_id in request.favorite_artist_ids]
        tracks = [cached_tracks[item_id] for item_id in request.favorite_track_ids]

    preferences = MusicPreferences(
        favorite_artists=[artist.name[:120] for artist in artists],
        favorite_songs=[track.title[:120] for track in tracks],
    )

    result = analyze_music_preferences(preferences)
    if isinstance(result, MusicAnalysisCompleted):
        scores = result.scores
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO music_profiles (
                    user_id, hip_hop, pop, rock, trap, drill, alternative_rock, rb,
                    analysis_comment, analyzed_at, analysis_version
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, clock_timestamp(), %s)
                ON CONFLICT (user_id) DO UPDATE SET
                    hip_hop = EXCLUDED.hip_hop,
                    pop = EXCLUDED.pop,
                    rock = EXCLUDED.rock,
                    trap = EXCLUDED.trap,
                    drill = EXCLUDED.drill,
                    alternative_rock = EXCLUDED.alternative_rock,
                    rb = EXCLUDED.rb,
                    analysis_comment = EXCLUDED.analysis_comment,
                    analyzed_at = EXCLUDED.analyzed_at,
                    analysis_version = EXCLUDED.analysis_version,
                    updated_at = EXCLUDED.analyzed_at
                RETURNING id
                """,
                (
                    user_id, scores.hip_hop, scores.pop, scores.rock, scores.trap,
                    scores.drill, scores.alternative_rock, scores.rb, result.comment,
                    "v1",
                ),
            )
            profile_id = cursor.fetchone()["id"]
        # The upsert locks this profile until all catalog and favorite writes finish.
        artist_ids, track_ids = save_catalog(connection, artists, tracks)
        with connection.cursor() as cursor:
            cursor.execute("DELETE FROM music_profile_artists WHERE music_profile_id = %s", (profile_id,))
            cursor.execute("DELETE FROM music_profile_tracks WHERE music_profile_id = %s", (profile_id,))
            for position, artist in enumerate(artists[:3], start=1):
                cursor.execute(
                    "INSERT INTO music_profile_artists (music_profile_id, artist_id, position) VALUES (%s, %s, %s)",
                    (profile_id, artist_ids[artist.id], position),
                )
            for position, track in enumerate(tracks[:3], start=1):
                cursor.execute(
                    "INSERT INTO music_profile_tracks (music_profile_id, track_id, position) VALUES (%s, %s, %s)",
                    (profile_id, track_ids[track.id], position),
                )
            award_badges(cursor, user_id, "music_dna_completed")
        saved = get_music_profile(connection, user_id)
        return MusicAnalysisCompleted(
            status="completed", scores=saved.scores, comment=saved.comment,
            favorite_artists=saved.favorite_artists, favorite_tracks=saved.favorite_tracks,
        )
    return result
