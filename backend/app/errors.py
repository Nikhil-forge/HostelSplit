"""Every error response is {"detail": "<string>"}."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("hostelsplit")
MAX_BODY_BYTES = 100_000


def describe_validation_error(errors: list[dict]) -> str:
    """One readable sentence about the first problem. Never echoes the submitted value."""
    if not errors:
        return "Invalid request."
    error = errors[0]
    if error.get("type") == "json_invalid":
        return "The request body is not valid JSON."
    location = [str(part) for part in error.get("loc", ())]
    if location and location[0] in ("body", "query", "path"):
        location = location[1:]
    message = str(error.get("msg", "Invalid value")).removeprefix("Value error, ")
    return f"{'.'.join(location)}: {message}" if location else message


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def validation_error(_request: Request, exc: RequestValidationError):
        return JSONResponse({"detail": describe_validation_error(exc.errors())}, status_code=422)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_request: Request, exc: StarletteHTTPException):
        detail = exc.detail if isinstance(exc.detail, str) else "The request failed."
        return JSONResponse({"detail": detail}, status_code=exc.status_code, headers=exc.headers)


class CatchAllErrors:
    """Turn crashes into JSON responses.

    This sits inside the CORS middleware, so the browser can still read the error.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        length = dict(scope["headers"]).get(b"content-length", b"0")
        if not length.isdigit() or int(length) > MAX_BODY_BYTES:
            too_big = JSONResponse({"detail": "The request is too large."}, status_code=413)
            return await too_big(scope, receive, send)
        started = False
        received = 0

        async def limited_receive():
            # Also covers uploads that do not announce their length.
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > MAX_BODY_BYTES:
                raise StarletteHTTPException(413, "The request is too large.")
            return message

        async def tracked_send(message):
            nonlocal started
            started = started or message["type"] == "http.response.start"
            await send(message)

        try:
            await self.app(scope, limited_receive, tracked_send)
        except Exception as exc:
            logger.exception("Unhandled error on %s %s", scope["method"], scope["path"])
            if started:
                raise
            if isinstance(exc, OperationalError):
                status, detail = 503, "The database is temporarily unavailable. Please try again."
            else:
                status, detail = 500, "Something went wrong on our side. Please try again."
            await JSONResponse({"detail": detail}, status_code=status)(scope, receive, send)
