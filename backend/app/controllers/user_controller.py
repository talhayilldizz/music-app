
from fastapi import HTTPException
from psycopg import Connection, sql
from psycopg.errors import UniqueViolation

from app.schemas.user_schema import UserRead, UserUpdate


UNIQUE_CONFLICT_MESSAGES = {
    "uq_users_username_lower": "Bu kullanıcı adı zaten kullanılıyor.",
    "uq_users_email_lower": "Bu e-posta adresi zaten kullanılıyor.",
}


def update_user_profile(
    connection: Connection,
    current_user: UserRead,
    data: UserUpdate,
) -> UserRead:
    """Oturum açmış kullanıcının yalnızca gönderdiği alanları günceller."""

    changes = data.model_dump(
        mode="json",
        exclude_unset=True,
    )

    # Pydantic şeması boş isteği zaten reddeder.
    # Bu kontrol controller'ın bağımsız kullanımını da korur.
    if not changes:
        raise HTTPException(
            status_code=422,
            detail="En az bir alan güncellenmelidir.",
        )

    assignments = sql.SQL(", ").join(
        sql.SQL("{} = %s").format(sql.Identifier(field))
        for field in changes
    )

    query = sql.SQL(
        """
        UPDATE users
        SET {assignments}
        WHERE id = %s
        RETURNING
            id,
            username,
            email,
            bio,
            profile_image_url,
            created_at
        """
    ).format(assignments=assignments)

    parameters = [
        *changes.values(),
        current_user.id,
    ]

    try:
        with connection.cursor() as cursor:
            cursor.execute(query, parameters)
            updated_user = cursor.fetchone()

    except UniqueViolation as exc:
        connection.rollback()

        constraint_name = exc.diag.constraint_name
        message = UNIQUE_CONFLICT_MESSAGES.get(constraint_name)

        if message is None:
            raise

        raise HTTPException(
            status_code=409,
            detail=message,
        ) from exc

    if updated_user is None:
        raise HTTPException(
            status_code=404,
            detail="Kullanıcı bulunamadı.",
        )

    return UserRead.model_validate(updated_user)
