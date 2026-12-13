from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.agents import router as agents_router
from app.api.analysis import router as analysis_router
from app.api.health import router as health_router
from app.core.config import settings

app = FastAPI(
    title="ClientPilot AI Service",
    version=settings.version,
    description="AI-powered client discovery and lead scoring microservice",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.cors_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(analysis_router)
app.include_router(agents_router)


@app.get("/")
async def root() -> dict:
    return {
        "name": "ClientPilot AI Service",
        "version": settings.version,
        "status": "running",
        "healthEndpoint": "/health",
    }
