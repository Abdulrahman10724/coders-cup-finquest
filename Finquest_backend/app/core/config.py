from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, AnyHttpUrl, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(ROOT / ".env", ROOT / "Finquest_backend" / ".env", ROOT / "Finquest_backend" / ".env.local"),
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
    execution_poll_seconds: float = Field(default=0.15, ge=0.05, le=30)
    sandbox_engine: Literal["docker", "local", "auto"] = "docker"
    sandbox_docker_binary: str = "docker"
    sandbox_image: str = "finquest-python-runtime:3.12.8-v1"
    sandbox_docker_runtime: str | None = None
    sandbox_seccomp_profile: str | None = None
    sandbox_staging_root: Path = ROOT / "Finquest_backend" / ".execution-work"
    competition_total_minutes: int = Field(default=120, ge=15, le=720)
    round_access_test_mode: bool = False
    auth_token_cache_ttl_seconds: int = Field(default=45, ge=0, le=300)
    db_pool_max_size: int = Field(default=20, ge=2, le=100)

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


def get_settings() -> Settings:
    # Not cached: ROUND_ACCESS_TEST_MODE and other .env edits must apply on the next request.
    return Settings()
