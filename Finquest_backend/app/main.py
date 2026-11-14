from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.api.router import router
from app.core.config import Settings, get_settings


def create_app(settings: Settings | None = None) -> FastAPI:
    config = settings or get_settings()
    production = config.app_env == "production"
    application = FastAPI(
        title="FinQuest API", version="0.4.0",
        description="Authenticated competition API with durable isolated Python execution.",
        docs_url=None if production else "/docs", redoc_url=None,
        openapi_url=None if production else "/openapi.json",
    )
    application.add_middleware(
        CORSMiddleware, allow_origins=config.allowed_origins,
        allow_credentials=False, allow_methods=["GET", "POST", "PUT", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["X-Request-ID"],
    )
    application.add_middleware(GZipMiddleware, minimum_size=1000)

    def error(request: Request, status: int, code: str, message: str) -> JSONResponse:
        return JSONResponse(status_code=status, content={"error": {
            "code": code, "message": message, "request_id": request.state.request_id,
        }})

    @application.middleware("http")
    async def request_context(request: Request, call_next):
        request.state.request_id = str(uuid4())
        try:
            response = await call_next(request)
        except Exception:
            # No request bodies or tokens in logs/responses. Add structured server
            # exception reporting with redaction before production API rollout.
            response = error(request, 500, "internal_error", "An unexpected error occurred.")
        origin = request.headers.get("origin")
        if origin and origin in config.allowed_origins:
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Vary"] = "Origin"
        response.headers["X-Request-ID"] = request.state.request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Cache-Control"] = "no-store"
        return response

    @application.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        if isinstance(exc.detail, dict):
            code = str(exc.detail.get("code", f"http_{exc.status_code}"))
            message = str(exc.detail.get("message", "Request could not be completed."))
        else:
            code = f"http_{exc.status_code}"
            message = exc.detail if isinstance(exc.detail, str) else "Request could not be completed."
        return error(request, exc.status_code, code, message)

    @application.exception_handler(RequestValidationError)
    async def validation_error(request: Request, _exc: RequestValidationError):
        return error(request, 422, "validation_error", "Request fields are invalid.")

    application.include_router(router)
    return application


app = create_app()
