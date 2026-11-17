import os
from pathlib import Path
import tempfile
import threading
from typing import Literal

from pydantic import AliasChoices, AnyHttpUrl, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = ROOT / "backend"
# On Vercel the variables come from the project settings; the files are simply absent.
_ENV_FILES = (
    ROOT / ".env",
    ROOT / ".env.local",
    BACKEND_ROOT / ".env",
    BACKEND_ROOT / ".env.local",
)
# Vercel (and AWS Lambda) functions run on a read-only filesystem except /tmp.
SERVERLESS = bool(os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"))
_WRITABLE_ROOT = Path(tempfile.gettempdir()) if SERVERLESS else BACKEND_ROOT
_SETTINGS_ENV_PREFIXES = (
    "APP_",
    "SUPABASE_",
    "PUBLIC_SUPABASE_",
    "DATABASE_",
    "ALLOWED_",
    "PARTICIPANT_",
    "EXECUTION_",
    "SANDBOX_",
    "COMPETITION_",
    "ROUND_",
    "AUTH_",
    "DB_",
    "WORKBENCH_",
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=_ENV_FILES,
        env_file_encoding="utf-8", extra="ignore", populate_by_name=True,
        hide_input_in_errors=True,
    )

    app_env: Literal["development", "test", "production"] = "development"
    allowed_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    supabase_url: AnyHttpUrl | None = Field(
        default=None, validation_alias=AliasChoices("SUPABASE_URL", "PUBLIC_SUPABASE_URL")
    )
    supabase_anon_key: SecretStr | None = Field(
        default=None, validation_alias=AliasChoices("SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY")
    )
    supabase_service_role_key: SecretStr | None = Field(
        default=None, validation_alias=AliasChoices("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY")
    )
    supabase_jwks_url: AnyHttpUrl | None = None
    database_url: SecretStr | None = None
    participant_login_url: AnyHttpUrl = "http://localhost:3000/login"

    execution_runtime_identifier: str = "python-3.12.8-numpy-2.1.3-pandas-2.2.3-v1"
    execution_wall_seconds: int = Field(default=20, ge=1, le=120)
    execution_memory_mb: int = Field(default=512, ge=128, le=2048)
    execution_cpu_cores: float = Field(default=1.0, gt=0, le=4)
    execution_pid_limit: int = Field(default=32, ge=8, le=128)
    execution_max_source_bytes: int = Field(default=65536, ge=1024, le=65536)
    execution_max_output_bytes: int = Field(default=102400, ge=4096, le=1048576)
    execution_max_artifacts: int = Field(default=5, ge=0, le=20)
    execution_max_artifact_bytes: int = Field(default=10485760, ge=1048576, le=10485760)
    execution_concurrent_jobs_per_team: int = Field(default=1, ge=1, le=1)
    execution_global_concurrency: int = Field(default=4, ge=1, le=64)
    execution_lease_seconds: int = Field(default=45, ge=15, le=300)
    execution_heartbeat_seconds: int = Field(default=5, ge=1, le=30)
    execution_poll_seconds: float = Field(default=0.05, ge=0.01, le=30)
    sandbox_engine: Literal["docker", "local", "auto"] = "local"
    sandbox_docker_binary: str = "docker"
    sandbox_image: str = "finquest-python-runtime:3.12.8-v1"
    sandbox_docker_runtime: str | None = None
    sandbox_seccomp_profile: str | None = None
    sandbox_staging_root: Path = _WRITABLE_ROOT / ".execution-work"
    competition_total_minutes: int = Field(default=120, ge=15, le=720)
    round_access_test_mode: bool = False
    auth_token_cache_ttl_seconds: int = Field(default=180, ge=0, le=300)
    # Each serverless instance holds its own pool, so keep it small there and point
    # DATABASE_URL at the Supabase transaction pooler (port 6543).
    db_pool_max_size: int = Field(default=5 if SERVERLESS else 64, ge=2, le=200)
    db_pool_min_size: int = Field(default=0 if SERVERLESS else 2, ge=0, le=50)
    # None = auto: disabled for the transaction pooler (port 6543), which cannot
    # keep server-side prepared statements across transactions.
    db_disable_prepared_statements: bool | None = None
    # 0 = automatic: twice the container's CPU quota (runs are CPU-bound).
    workbench_max_concurrency: int = Field(default=0, ge=0, le=64)
    # Idle pre-started interpreters for the non-fork fallback (Windows). Each costs ~65 MB.
    workbench_warm_pool_size: int = Field(default=0, ge=0, le=16)
    workbench_rate_limit_per_minute: int = Field(default=30, ge=5, le=300)

    @field_validator("allowed_origins")
    @classmethod
    def explicit_origins(cls, origins: list[str]) -> list[str]:
        from urllib.parse import urlsplit

        for origin in origins:
            parsed = urlsplit(origin)
            if (parsed.scheme not in {"http", "https"} or not parsed.netloc
                    or parsed.path or parsed.query or parsed.fragment
                    or parsed.username or parsed.password or "*" in origin):
                raise ValueError("Use explicit HTTP(S) origins without paths or credentials")
        return origins

    @model_validator(mode="after")
    def prevent_production_round_bypass(self):
        if self.app_env == "production" and self.round_access_test_mode:
            raise ValueError("ROUND_ACCESS_TEST_MODE cannot be enabled when APP_ENV=production")
        return self


_settings_lock = threading.Lock()
_cached_settings_fingerprint: tuple | None = None
_cached_settings_instance: Settings | None = None


def _compute_settings_fingerprint() -> tuple:
    file_states = []
    for path in _ENV_FILES:
        try:
            st = path.stat()
            file_states.append((str(path), st.st_mtime_ns, st.st_size))
        except OSError:
            file_states.append((str(path), None, None))
    env_vars = tuple(
        sorted(
            (k, v)
            for k, v in os.environ.items()
            if k.startswith(_SETTINGS_ENV_PREFIXES)
        )
    )
    return (tuple(file_states), env_vars)


def get_settings() -> Settings:
    """Return cached Settings while automatically invalidating on .env or os.environ changes."""
    global _cached_settings_fingerprint, _cached_settings_instance
    fingerprint = _compute_settings_fingerprint()
    if _cached_settings_instance is not None and _cached_settings_fingerprint == fingerprint:
        return _cached_settings_instance
    with _settings_lock:
        if _cached_settings_instance is not None and _cached_settings_fingerprint == fingerprint:
            return _cached_settings_instance
        instance = Settings()
        _cached_settings_fingerprint = fingerprint
        _cached_settings_instance = instance
        return instance
