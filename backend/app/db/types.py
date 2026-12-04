import uuid

from sqlalchemy import JSON, Uuid
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.types import TypeDecorator

# Los modelos usaban UUID y JSONB del dialecto de Postgres, que SQLite no sabe
# compilar. Estos dos tipos valen en los dos motores: SQLite guarda el UUID como
# CHAR(32) y el JSON como texto, y contra Postgres siguen saliendo las columnas
# nativas de siempre.
JSONField = JSON().with_variant(JSONB(), "postgresql")


class GUID(TypeDecorator):
    """UUID que también acepta strings al filtrar, como el tipo de Postgres.

    Media app compara contra el `sub` del JWT, que es un string. El tipo de
    Postgres lo convertía solo; el genérico exige uuid.UUID y si no, revienta
    con "'str' object has no attribute 'hex'" a mitad de la consulta.
    """

    impl = Uuid(as_uuid=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if isinstance(value, str):
            return uuid.UUID(value)
        return value
