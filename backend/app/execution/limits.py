from dataclasses import dataclass

from app.core.config import Settings


@dataclass(frozen=True)
class ExecutionLimits:
    wall_seconds: int
    memory_mb: int
    cpu_cores: float
    pid_limit: int
    source_bytes: int
    output_bytes: int
    artifact_count: int
    artifact_bytes: int

    @classmethod
    def from_settings(cls, settings: Settings) -> "ExecutionLimits":
        return cls(
            wall_seconds=settings.execution_wall_seconds,
            memory_mb=settings.execution_memory_mb,
            cpu_cores=settings.execution_cpu_cores,
            pid_limit=settings.execution_pid_limit,
            source_bytes=settings.execution_max_source_bytes,
            output_bytes=settings.execution_max_output_bytes,
            artifact_count=settings.execution_max_artifacts,
            artifact_bytes=settings.execution_max_artifact_bytes,
        )
