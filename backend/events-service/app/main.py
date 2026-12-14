import json
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from prometheus_fastapi_instrumentator import Instrumentator

from app.cache import close_default_cache
from app.routers import router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await close_default_cache()


app = FastAPI(title="events-service", lifespan=lifespan)
app.include_router(router)
Instrumentator(excluded_handlers=[r"^/health$", r"^/metrics$"]).instrument(
    app
).expose(app)


@app.middleware("http")
async def bitacora(request: Request, call_next):
    correlation_id = request.headers.get("X-Correlation-Id", str(uuid.uuid4()))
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
        if "query" in loc:
            return JSONResponse(
                status_code=400, content={"detail": "invalid query parameter"}
            )
    return JSONResponse(status_code=400, content={"detail": "invalid body"})
