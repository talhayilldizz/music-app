from uuid import UUID

from psycopg import Connection

from app.schemas.post_schema import CatalogArtist, CatalogTrack


# Only SQL structure is interpolated; caller values remain query parameters.
TRACK_JSON = """
jsonb_build_object(
    'id', t.spotify_track_id, 'title', t.title, 'album_name', t.album_name,
    'cover_image_url', t.cover_image_url, 'spotify_url', t.spotify_url,
    'artists', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', a.spotify_artist_id, 'name', a.name) ORDER BY a.name, a.id)
        FROM track_artists ta JOIN artists a ON a.id = ta.artist_id
        WHERE ta.track_id = t.id
    ), '[]'::jsonb)
)
"""


def read_catalog(
    connection: Connection, artist_ids: list[str], track_ids: list[str],
) -> tuple[dict[str, CatalogArtist], dict[str, CatalogTrack]]:
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT spotify_artist_id AS id, name FROM artists WHERE spotify_artist_id = ANY(%s)",
            (artist_ids,),
        )
        artists = {row["id"]: CatalogArtist.model_validate(row) for row in cursor.fetchall()}
        cursor.execute(
            f"SELECT {TRACK_JSON} AS track FROM tracks t WHERE t.spotify_track_id = ANY(%s)",
            (track_ids,),
        )
        tracks = {}
        for row in cursor.fetchall():
            track = CatalogTrack.model_validate(row["track"])
            if track.artists:
                tracks[track.id] = track
    return artists, tracks


def save_catalog(
    connection: Connection, artists: list[CatalogArtist], tracks: list[CatalogTrack],
) -> tuple[dict[str, UUID], dict[str, UUID]]:
    """Kaydı çağıranın transaction'ında yapar; Spotify ID'lerini yerel ID'lere eşler."""
    all_artists = {artist.id: artist for track in tracks for artist in track.artists}
    all_artists.update({artist.id: artist for artist in artists})
    artist_ids = {}
    track_ids = {}
    with connection.cursor() as cursor:
        # Shared catalog rows are always locked in the same order.
        for spotify_id, artist in sorted(all_artists.items()):
            cursor.execute(
                """
                INSERT INTO artists (spotify_artist_id, name) VALUES (%s, %s)
                ON CONFLICT (spotify_artist_id) DO UPDATE SET
                    name = EXCLUDED.name, metadata_updated_at = now()
                RETURNING id
                """,
                (spotify_id, artist.name),
            )
            artist_ids[spotify_id] = cursor.fetchone()["id"]
        for track in sorted(tracks, key=lambda item: item.id):
            cursor.execute(
                """
                INSERT INTO tracks (spotify_track_id, title, album_name, spotify_url, cover_image_url)
                VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT (spotify_track_id) DO UPDATE SET
                    title = EXCLUDED.title, album_name = EXCLUDED.album_name,
                    spotify_url = EXCLUDED.spotify_url, cover_image_url = EXCLUDED.cover_image_url,
                    metadata_updated_at = now()
                RETURNING id
                """,
                (track.id, track.title, track.album_name, track.spotify_url, track.cover_image_url),
            )
            local_track_id = cursor.fetchone()["id"]
            track_ids[track.id] = local_track_id
            cursor.execute("DELETE FROM track_artists WHERE track_id = %s", (local_track_id,))
            for artist in sorted(track.artists, key=lambda item: item.id):
                cursor.execute(
                    "INSERT INTO track_artists (track_id, artist_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                    (local_track_id, artist_ids[artist.id]),
                )
    return artist_ids, track_ids
