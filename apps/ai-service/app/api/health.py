import time
from datetime import datetime, timezone

import redis.asyncio as aioredis
from fastapi import APIRouter

from app.core.config import settings

router = APIRouter(prefix="/health", tags=["health"])
_START_TIME = time.monotonic()


async def _check_redis() -> dict:
    start = time.monotonic()
    client = aioredis.from_url(settings.redis_url, socket_connect_timeout=2)
    try:
        pong = await client.ping()
        latency_ms = round((time.monotonic() - start) * 1000)
        return {
            "name": "redis",
            "status": "healthy" if pong else "unhealthy",
            "latencyMs": latency_ms,
        }
    except Exception as exc:
        latency_ms = round((time.monotonic() - start) * 1000)
        return {
            "name": "redis",
            "status": "unhealthy",
            "latencyMs": latency_ms,
            "message": str(exc),
        }
    finally:
        await client.aclose()


@router.get("")
async def health_check() -> dict:
    redis_health = await _check_redis()
    status = "healthy" if redis_health["status"] == "healthy" else "degraded"

    return {
        "service": "ai-service",
        "status": status,
        "version": settings.version,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "uptimeSeconds": int(time.monotonic() - _START_TIME),
        "dependencies": {
            "redis": redis_health,
        },
    }
