from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .api import health, plans, preflight, templates
from .config import APP_VERSION, PROJECT_DIR, settings
from .db.sqlite import init_db
from .domain.plan_state import DomainError


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    settings.originals_dir.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(
    title="ResearchFlow API",
    version=APP_VERSION,
    description="Phase 1 skeleton: search plan preview and confirmation gate. No connector is enabled.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.allowed_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("X-Frame-Options", "DENY")
    if request.url.path.startswith("/api") or request.url.path == "/health":
        response.headers.setdefault("Cache-Control", "no-store")
    return response


@app.exception_handler(DomainError)
async def domain_error_handler(request: Request, exc: DomainError) -> JSONResponse:
    return JSONResponse(status_code=exc.http_status, content={"error": {"code": exc.code, "message": exc.message}})


app.include_router(health.router, tags=["health"])
app.include_router(preflight.router, prefix="/api", tags=["preflight"])
app.include_router(templates.router, prefix="/api", tags=["templates"])
app.include_router(plans.router, prefix="/api", tags=["plans"])

dist_dir = Path(PROJECT_DIR) / "app" / "dist"
if dist_dir.is_dir():
    app.mount("/", StaticFiles(directory=str(dist_dir), html=True), name="ui")
