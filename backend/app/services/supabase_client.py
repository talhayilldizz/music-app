from functools import lru_cache

from supabase import Client, create_client
from supabase.client import ClientOptions

from app.core.config import settings


@lru_cache(maxsize=1)
def get_supabase_client() -> Client:
    return create_client(
        settings.SUPABASE_URL,
        settings.SUPABASE_SECRET_KEY.get_secret_value(),
        options=ClientOptions(
            persist_session=False,
            auto_refresh_token=False,
            storage_client_timeout=15,
        ),
    )