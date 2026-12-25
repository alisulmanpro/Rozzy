from fastapi import FastAPI
from app.google_auth import router
from app.security import SecurityMiddleware, RateLimiter
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

app = FastAPI(
    title="ROZZY Authentication Preview",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

app.include_router(router, prefix="/v1")


app.add_middleware(
    SecurityMiddleware,
    limiter=RateLimiter(10),
    max_body=8192,
)


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    return JSONResponse(
        status_code=422,
        content={"detail": "Invalid authentication request"},
    )
