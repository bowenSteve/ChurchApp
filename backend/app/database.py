import os
import sys
from pathlib import Path

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker


def _resolve_app_dir() -> Path:
    """Where church.db and uploads/ live.

    Priority: an explicit CHURCH_DATA_DIR (set by the Electron main process to
    a per-user data folder, so an app update never wipes user data) > next to
    the frozen .exe (PyInstaller sets sys.frozen) > the backend/ source
    checkout (plain `uvicorn app.main:app` dev workflow).
    """
    env_dir = os.environ.get("CHURCH_DATA_DIR")
    if env_dir:
        return Path(env_dir)
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


def _resolve_resources_dir() -> Path:
    """Where bundled read-only assets (the built frontend) live.

    Deliberately separate from APP_DIR: this points at the app's own install
    location (next to the frozen .exe), which an auto-update is free to
    replace — unlike APP_DIR, which must never move or be wiped.
    """
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


APP_DIR = _resolve_app_dir()
APP_DIR.mkdir(parents=True, exist_ok=True)

RESOURCES_DIR = _resolve_resources_dir()

SQLALCHEMY_DATABASE_URL = f"sqlite:///{(APP_DIR / 'church.db').as_posix()}"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def sync_missing_columns() -> list[tuple[str, str]]:
    """Adds columns that exist on the model but not yet in the SQLite table.

    Stopgap for schema evolution during active development, since v1 has no
    Alembic migrations (see plan scope cuts). Only additive, never drops or
    renames — safe to run on every startup against an existing church.db.
    """
    inspector = inspect(engine)
    added: list[tuple[str, str]] = []
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not inspector.has_table(table.name):
                continue
            existing_columns = {col["name"] for col in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name in existing_columns:
                    continue
                col_type = column.type.compile(dialect=engine.dialect)
                default_clause = ""
                if column.default is not None and column.default.is_scalar:
                    value = column.default.arg
                    if isinstance(value, bool):
                        default_clause = f" DEFAULT {1 if value else 0}"
                    elif isinstance(value, (int, float)):
                        default_clause = f" DEFAULT {value}"
                    elif isinstance(value, str):
                        default_clause = f" DEFAULT '{value}'"
                conn.execute(
                    text(f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {col_type}{default_clause}')
                )
                added.append((table.name, column.name))
    return added


def _migrate_theme_overrides(conn) -> None:
    # Plans used to store black as their "theme" even though it was never
    # shown. Themes are now overrides (null = use Settings), so clear that
    # placeholder rather than have every old plan override the global colour.
    conn.execute(text("UPDATE mass_plans SET theme_color = NULL WHERE theme_color = '#000000'"))


def _migrate_font_size_to_max(conn) -> None:
    # font_size_px was a single fixed size; it's now the ceiling of the
    # auto-fit range. Carry over whatever the parish had chosen.
    conn.execute(
        text(
            "UPDATE settings SET max_font_size_px = MIN(MAX(font_size_px, 60), 400) "
            "WHERE font_size_px IS NOT NULL AND font_size_px != 48"
        )
    )


def _migrate_chorus_kind(conn) -> None:
    # Verses someone already labelled as a chorus become chorus-type verses.
    conn.execute(
        text(
            "UPDATE song_verses SET kind = 'chorus' WHERE lower(label) LIKE '%chorus%' "
            "OR lower(label) LIKE '%refrain%' OR lower(label) LIKE '%kiitikio%' "
            "OR lower(label) LIKE '%kibwagizo%'"
        )
    )


# Append-only. Each runs exactly once per database, recorded by name.
DATA_MIGRATIONS = [
    ("2026_12_theme_overrides", _migrate_theme_overrides),
    ("2026_12_font_size_to_max", _migrate_font_size_to_max),
    ("2026_12_chorus_kind", _migrate_chorus_kind),
]


def run_data_migrations() -> None:
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE IF NOT EXISTS app_migrations (name TEXT PRIMARY KEY)"))
        done = {row[0] for row in conn.execute(text("SELECT name FROM app_migrations"))}
        for name, migrate in DATA_MIGRATIONS:
            if name in done:
                continue
            migrate(conn)
            conn.execute(text("INSERT INTO app_migrations (name) VALUES (:name)"), {"name": name})
