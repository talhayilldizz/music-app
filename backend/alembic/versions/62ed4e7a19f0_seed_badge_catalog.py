"""Seed the shared badge catalog."""

from alembic import op

revision = "62ed4e7a19f0"
down_revision = "84d2f6a91c3b"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        INSERT INTO badges (name, description, condition_type, threshold, icon_url)
        VALUES
            (
                'Plak Beşlisi', 'Beş şarkı gönderisi yayımla.', 'post_count', 5,
                'https://afxnrvmgzgpmvxuvtjqv.supabase.co/storage/v1/object/public/badges/post_5.png'
            ),
            (
                'Yeşil Işık', 'Spotify hesabını bağla.', 'spotify_connected', 1,
                'https://afxnrvmgzgpmvxuvtjqv.supabase.co/storage/v1/object/public/badges/spotify.png'
            ),
            (
                'Ritmimi Buldum', 'İlk Müzik DNA’sı analizini tamamla.', 'music_dna_completed', 1,
                'https://afxnrvmgzgpmvxuvtjqv.supabase.co/storage/v1/object/public/badges/dna.png'
            )
        ON CONFLICT (name) DO UPDATE SET
            description = EXCLUDED.description,
            condition_type = EXCLUDED.condition_type,
            threshold = EXCLUDED.threshold,
            icon_url = EXCLUDED.icon_url
        """
    )


def downgrade() -> None:
    # Keep catalog IDs and any earned badges when rolling back the migration.
    pass
