from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, File, Query, UploadFile

from app.core.config import Settings, get_settings
from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.repositories.competition import CompetitionRepository
from app.schemas.competition import (
    ChallengeSummary, DatasetPreview, DatasetSummary, DraftUpdate, FinalizeRequest,
    IntroStatus, MeResponse, ReadReceipt, RoundDetail, RoundSummary, SignedDownload, StoryEvent,
    SubmissionDraft, SubmissionRecord, SubmissionsResponse, Team, UploadReceipt,
)
from app.services.storage import (
    preview_csv, remove_submission_file, signed_download, upload_submission_file,
    validate_upload,
)
from app.services.round_access import RoundAccessService, round_access_dependency

router = APIRouter(tags=["competition"])
# Round 1 datasets and every Round 1 write are closed once the team leaves Round 1.
round_one_access = round_access_dependency(1)


def repository(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
) -> CompetitionRepository:
    return CompetitionRepository(connection, user)


@router.get("/me", response_model=MeResponse)
def me(repo: CompetitionRepository = Depends(repository)):
    return repo.me()


@router.get("/bootstrap")
def bootstrap(
    repo: CompetitionRepository = Depends(repository),
    settings: Settings = Depends(get_settings),
):
    """Load the participant shell through one authenticated request/DB connection."""
    access = RoundAccessService(repo.connection, repo.user, settings).decision(1)
    return {"me": repo.me(), "rounds": repo.rounds(), "story_events": repo.story_events(),
            "round_access": access.payload()}


@router.get("/round-access")
def round_access(
    requested_round: int = Query(..., ge=1, le=3),
    repo: CompetitionRepository = Depends(repository),
    settings: Settings = Depends(get_settings),
):
    return RoundAccessService(repo.connection, repo.user, settings).decision(requested_round).payload()


@router.post("/me/intro-complete", response_model=IntroStatus)
def complete_intro(repo: CompetitionRepository = Depends(repository)):
    return repo.complete_intro()


@router.get("/teams/me", response_model=Team)
def my_team(repo: CompetitionRepository = Depends(repository)):
    return repo.me()["team"]


@router.get("/rounds", response_model=list[RoundSummary])
def rounds(repo: CompetitionRepository = Depends(repository)):
    return repo.rounds()


@router.get("/rounds/official-timers")
def official_timers(repo: CompetitionRepository = Depends(repository)):
    return repo.official_timers()


@router.get("/rounds/{round_id}", response_model=RoundDetail)
def round_detail(round_id: UUID, repo: CompetitionRepository = Depends(repository)):
    return repo.round_detail(round_id)


@router.get("/challenges", response_model=list[ChallengeSummary])
def challenges(round_id: UUID | None = None, repo: CompetitionRepository = Depends(repository)):
    return repo.challenges(round_id)


@router.get("/challenges/{challenge_id}", response_model=ChallengeSummary)
def challenge(challenge_id: UUID, repo: CompetitionRepository = Depends(repository)):
    return repo.challenge(challenge_id)


@router.get("/datasets", response_model=list[DatasetSummary])
def datasets(repo: CompetitionRepository = Depends(repository), _access=Depends(round_one_access)):
    return repo.datasets()


@router.get("/datasets/{dataset_id}/preview", response_model=DatasetPreview)
def dataset_preview(
    dataset_id: UUID, offset: int = Query(0, ge=0), limit: int = Query(25, ge=1, le=100),
    repo: CompetitionRepository = Depends(repository), settings: Settings = Depends(get_settings),
    _access=Depends(round_one_access),
):
    dataset = repo.dataset(dataset_id)
    if dataset["media_type"] != "text/csv":
        from fastapi import HTTPException
        raise HTTPException(415, "Preview is available for CSV datasets; download this file to inspect it.")
    columns, rows = preview_csv(settings, dataset["storage_path"], offset=offset, limit=limit)
    public_dataset = {key: value for key, value in dataset.items() if key != "storage_path"}
    return {"dataset": public_dataset, "columns": columns, "rows": rows, "offset": offset,
            "limit": limit, "returned": len(rows), "total_rows": dataset["row_count"]}


@router.post("/datasets/{dataset_id}/download-url", response_model=SignedDownload)
def dataset_download(
    dataset_id: UUID, repo: CompetitionRepository = Depends(repository),
    settings: Settings = Depends(get_settings), _access=Depends(round_one_access),
):
    dataset = repo.dataset(dataset_id)
    return {"url": signed_download(settings, dataset["storage_path"]), "expires_in": 60,
            "filename": dataset["original_filename"]}


@router.get("/submissions", response_model=SubmissionsResponse)
def submissions(repo: CompetitionRepository = Depends(repository)):
    return repo.submissions()


@router.put("/submissions/{challenge_id}/draft", response_model=SubmissionDraft)
def save_draft(challenge_id: UUID, payload: DraftUpdate, repo: CompetitionRepository = Depends(repository), _access=Depends(round_one_access)):
    draft = repo.save_draft(challenge_id, payload.structured_answer, payload.code, payload.expected_revision)
    if "challenge_title" in draft and "files" in draft:
        return draft
    state = repo.submissions()
    matching = next((item for item in state["drafts"] if item["id"] == draft["id"]), None)
    return matching or {**draft, "challenge_title": repo.challenge(challenge_id)["title"], "files": []}


@router.post("/submissions/{challenge_id}/files", response_model=UploadReceipt, status_code=201)
async def upload_evidence(
    challenge_id: UUID, file: UploadFile = File(...), repo: CompetitionRepository = Depends(repository),
    settings: Settings = Depends(get_settings), _access=Depends(round_one_access),
):
    filename, media_type, content, digest = await validate_upload(file)
    draft = repo.ensure_draft(challenge_id)
    path = upload_submission_file(settings, team_id=draft["team_id"], challenge_id=challenge_id,
                                  filename=filename, media_type=media_type, content=content)
    try:
        return repo.add_draft_file(draft, path=path, filename=filename, media_type=media_type,
                                   size=len(content), digest=digest)
    except Exception:
        remove_submission_file(settings, path)
        raise


@router.post("/submissions/{challenge_id}/finalize", response_model=SubmissionRecord)
def finalize(challenge_id: UUID, payload: FinalizeRequest, repo: CompetitionRepository = Depends(repository), _access=Depends(round_one_access)):
    return repo.finalize(challenge_id, payload.idempotency_key)


@router.get("/story-events", response_model=list[StoryEvent])
def story_events(repo: CompetitionRepository = Depends(repository)):
    return repo.story_events()


@router.post("/story-events/{event_id}/read", response_model=ReadReceipt)
def mark_story_read(event_id: UUID, repo: CompetitionRepository = Depends(repository)):
    return repo.mark_story_read(event_id)
