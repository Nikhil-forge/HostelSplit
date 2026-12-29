"""Assemble the FastAPI application from a Settings object."""

import asyncio

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import sessionmaker

from app.config import Settings
from app.db import MAX_CONNECTIONS, make_engine
from app.errors import CatchAllErrors, register_error_handlers
from app.ratelimit import RateLimiter
from app.routers import auth, expenses, groups, reports, settlements


def create_app(settings: Settings) -> FastAPI:
    app = FastAPI(title="HostelSplit API")
    engine = make_engine(settings.database_url)
    app.state.settings = settings
    app.state.limiter = RateLimiter()
    app.state.database_slots = asyncio.Semaphore(MAX_CONNECTIONS)
    app.state.engine = engine
    app.state.sessionmaker = sessionmaker(engine, expire_on_commit=False)

    register_error_handlers(app)
    app.add_middleware(CatchAllErrors)
    # Added last so it is outermost and also covers error responses.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["Content-Disposition"],
        max_age=600,
    )

    for module in (auth, groups, expenses, settlements, reports):
        app.include_router(module.router)
    if settings.allow_dev_login:
        app.include_router(auth.dev_router)

    # Deliberately does not touch the database, so health checks do not keep Neon awake.
    @app.get("/api/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    return app
