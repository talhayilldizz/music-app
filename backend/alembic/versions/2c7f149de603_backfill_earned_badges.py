"""Award badges for achievements already recorded in the application."""

from alembic import op

revision = "2c7f149de603"
down_revision = "a6c4b2e98d31"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        WITH progress AS (
            SELECT user_id, 'post_count' AS condition_type, count(*) AS total
            FROM posts GROUP BY user_id
            UNION ALL
            SELECT user_id, 'spotify_connected', 1 FROM spotify_accounts
            UNION ALL
            SELECT user_id, 'music_dna_completed', 1 FROM music_profiles
            WHERE analysis_comment IS NOT NULL AND analyzed_at IS NOT NULL
        )
        INSERT INTO user_badges (user_id, badge_id)
        SELECT p.user_id, b.id FROM progress p JOIN badges b
            ON b.condition_type = p.condition_type AND b.threshold <= p.total
        ON CONFLICT (user_id, badge_id) DO NOTHING
        """
    )


def downgrade() -> None:
    # Earned badges are retained when the application is rolled back.
    pass
