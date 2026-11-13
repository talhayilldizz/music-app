"""Reference catalog tracks and artists from music profiles."""
from alembic import op
import sqlalchemy as sa

revision = "e6b1937a42c0"
down_revision = "d82e41b90c73"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "music_profile_artists",
        sa.Column("music_profile_id", sa.UUID(), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("artist_id", sa.UUID(), nullable=False),
        sa.PrimaryKeyConstraint("music_profile_id", "position"),
        sa.ForeignKeyConstraint(["music_profile_id"], ["music_profiles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["artist_id"], ["artists.id"]),
        sa.CheckConstraint("position BETWEEN 1 AND 3", name="ck_music_profile_artists_position"),
        sa.UniqueConstraint("music_profile_id", "artist_id", name="uq_music_profile_artists_artist"),
    )
    op.create_table(
        "music_profile_tracks",
        sa.Column("music_profile_id", sa.UUID(), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("track_id", sa.UUID(), nullable=False),
        sa.PrimaryKeyConstraint("music_profile_id", "position"),
        sa.ForeignKeyConstraint(["music_profile_id"], ["music_profiles.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["track_id"], ["tracks.id"]),
        sa.CheckConstraint("position BETWEEN 1 AND 3", name="ck_music_profile_tracks_position"),
        sa.UniqueConstraint("music_profile_id", "track_id", name="uq_music_profile_tracks_track"),
    )


def downgrade() -> None:
    op.drop_table("music_profile_tracks")
    op.drop_table("music_profile_artists")
