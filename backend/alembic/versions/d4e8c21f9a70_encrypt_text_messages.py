"""Encrypt existing chat text and require encrypted storage."""

from alembic import op
from cryptography.fernet import Fernet
import sqlalchemy as sa

from app.core.config import settings

revision = "d4e8c21f9a70"
down_revision = "f51bb8c9140a"
branch_labels = None
depends_on = None

TABLES = ("song_messages", "song_message_requests")
ENCRYPTED_CHECK = (
    "(message_type = 'song' AND track_id IS NOT NULL AND text_content IS NULL) OR "
    "(message_type = 'text' AND track_id IS NULL AND text_content IS NOT NULL "
    "AND text_content ~ '^gAAAA[A-Za-z0-9_-]+={0,2}$' AND char_length(text_content) <= 12000)"
)
PLAIN_CHECK = (
    "(message_type = 'song' AND track_id IS NOT NULL AND text_content IS NULL) OR "
    "(message_type = 'text' AND track_id IS NULL AND text_content IS NOT NULL "
    "AND text_content ~ '[^[:space:]]' AND char_length(text_content) <= 2000)"
)


def upgrade() -> None:
    connection = op.get_bind()
    for table in TABLES:
        connection.execute(sa.text(f"LOCK TABLE {table} IN ACCESS EXCLUSIVE MODE"))

    has_text = any(connection.scalar(sa.text(
        f"SELECT EXISTS (SELECT 1 FROM {table} WHERE message_type = 'text')"
    )) for table in TABLES)
    cipher = None
    if has_text:
        try:
            cipher = Fernet(settings.MESSAGE_ENCRYPTION_KEY.get_secret_value().encode("ascii"))
        except (ValueError, TypeError, UnicodeError):
            raise RuntimeError("Set a valid MESSAGE_ENCRYPTION_KEY before migrating chat text.") from None

    for table in TABLES:
        op.drop_constraint(f"ck_{table}_content", table, type_="check")
        if cipher is not None:
            after = None
            while True:
                where = "message_type = 'text'"
                if after is not None:
                    where += " AND id > :after"
                rows = connection.execute(sa.text(
                    f"SELECT id, text_content FROM {table} WHERE {where} ORDER BY id LIMIT 500"
                ), {"after": after} if after is not None else {}).mappings().all()
                if not rows:
                    break
                for row in rows:
                    connection.execute(sa.text(
                        f"UPDATE {table} SET text_content = :content WHERE id = :id"
                    ), {"content": cipher.encrypt(row["text_content"].encode("utf-8")).decode("ascii"), "id": row["id"]})
                after = rows[-1]["id"]
        op.create_check_constraint(f"ck_{table}_content", table, ENCRYPTED_CHECK)


def downgrade() -> None:
    connection = op.get_bind()
    for table in TABLES:
        connection.execute(sa.text(f"LOCK TABLE {table} IN ACCESS EXCLUSIVE MODE"))
        if connection.scalar(sa.text(f"SELECT EXISTS (SELECT 1 FROM {table} WHERE message_type = 'text')")):
            raise RuntimeError("Cannot downgrade while encrypted chat text exists.")
    for table in TABLES:
        op.drop_constraint(f"ck_{table}_content", table, type_="check")
        op.create_check_constraint(f"ck_{table}_content", table, PLAIN_CHECK)
