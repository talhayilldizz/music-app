from io import BytesIO
from uuid import UUID, uuid4

from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings
from app.services.supabase_client import get_supabase_client


MAX_FILE_SIZE = 5 * 1024 * 1024
MAX_PIXELS = 25_000_000


def prepare_avatar(content: bytes) -> bytes:
    if not content:
        raise HTTPException(400, "Boş dosya yüklenemez.")

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(413, "Fotoğraf en fazla 5 MB olabilir.")

    try:
        with Image.open(
            BytesIO(content),
            formats=["JPEG", "PNG", "WEBP"],
        ) as image:
            if image.width * image.height > MAX_PIXELS:
                raise HTTPException(400, "Fotoğrafın çözünürlüğü çok yüksek.")

            image.load()

            oriented = ImageOps.exif_transpose(image)
            oriented.thumbnail((512, 512), Image.Resampling.LANCZOS)

            pixels = oriented.convert("RGBA")
            clean_image = Image.new("RGBA", pixels.size)
            clean_image.paste(pixels)

            output = BytesIO()
            clean_image.save(output, format="WEBP", quality=85)
            return output.getvalue()

    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombError,
    ) as exc:
        raise HTTPException(
            400,
            "Geçerli bir JPEG, PNG veya WebP fotoğraf seç.",
        ) from exc


def upload_avatar(user_id: UUID, content: bytes) -> tuple[str, str]:
    image_bytes = prepare_avatar(content)
    path = f"{user_id}/{uuid4().hex}.webp"

    try:
        bucket = get_supabase_client().storage.from_(
            settings.SUPABASE_STORAGE_BUCKET
        )

        bucket.upload(
            path=path,
            file=image_bytes,
            file_options={
                "content-type": "image/webp",
                "upsert": "false",
            },
        )

        public_url = bucket.get_public_url(path)
        return path, public_url

    except Exception as exc:
        raise HTTPException(
            502,
            "Fotoğraf yüklenemedi. Biraz sonra tekrar dene.",
        ) from exc

def delete_avatar(path: str) -> None:
    bucket = get_supabase_client().storage.from_(
        settings.SUPABASE_STORAGE_BUCKET
    )
    bucket.remove([path])