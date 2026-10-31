from collections.abc import Generator
import psycopg
from psycopg.rows import dict_row
from app.core.config import settings

DATABASE_URL = settings.DATABASE_URL.replace(
    "postgresql+psycopg://",
    "postgresql://",
    1,
)

def get_db() -> Generator[psycopg.Connection, None, None]:
    with psycopg.connect(
        DATABASE_URL,
        row_factory=dict_row,
        connect_timeout=5,
    ) as connection:
        yield connection