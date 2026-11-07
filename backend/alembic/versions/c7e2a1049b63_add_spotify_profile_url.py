"""Store Spotify's public profile URL separately from the account-linking ID."""
from alembic import op
import sqlalchemy as sa

revision = "c7e2a1049b63"
down_revision = "8f2f87905e10"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Existing account links/tokens are preserved; URL arrives on reauthorization.
    op.add_column("spotify_accounts", sa.Column("spotify_profile_url", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("spotify_accounts", "spotify_profile_url")
