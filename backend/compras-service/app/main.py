import json
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from prometheus_fastapi_instrumentator import Instrumentator

from app.assistant_router import get_assistant_store
from app.assistant_router import router as assistant_router
from app.recommendations_router import router as recommendations_router
from app.routers import router


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    if get_assistant_store.cache_info().currsize:
        await get_assistant_store().close()
        get_assistant_store.cache_clear()


app = FastAPI(title="compras-service", lifespan=lifespan)
app.include_router(recommendations_router)
app.include_router(router)
app.include_router(assistant_router)
Instrumentator(excluded_handlers=[r"^/health$", r"^/metrics$"]).instrument(
    app
).expose(app)


@app.middleware("http")
async def bitacora(request: Request, call_next):
    correlation_id = (
        request.headers.get("X-Correlation-Id") or str(uuid.uuid4())
    )
    request.state.correlation_id = correlation_id
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        log = {
            "method": request.method,
            "path": request.url.path,
            "status_code": 500,
            "duration_ms": duration_ms,
            "correlation_id": correlation_id,
        }
        print(json.dumps(log), flush=True)
        return JSONResponse(
            status_code=500,
            content={"detail": "internal server error"},
            headers={"X-Correlation-Id": correlation_id},
        )

    duration_ms = round((time.perf_counter() - start) * 1000, 2)
    log = {
        "method": request.method,
        "path": request.url.path,
        "status_code": response.status_code,
        "duration_ms": duration_ms,
        "correlation_id": correlation_id,
    }
    print(json.dumps(log), flush=True)

    response.headers["X-Correlation-Id"] = correlation_id
    return response


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    for err in exc.errors():
        loc = err.get("loc", ())
        if "path" in loc:
            return JSONResponse(
                status_code=400, content={"detail": "invalid path parameter"}
            )
    return JSONResponse(status_code=400, content={"detail": "invalid body"})
