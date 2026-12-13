from __future__ import annotations

import asyncio
import json
from abc import ABC, abstractmethod
from typing import Any

import httpx
from pydantic import BaseModel, Field

from app.core.config import settings

# USD per 1M tokens (approximate standard pricing)
MODEL_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "gpt-4o-mini": (0.15, 0.60),
    "gpt-4o": (2.50, 10.00),
    "gpt-4.1-mini": (0.40, 1.60),
    "gpt-4.1": (2.00, 8.00),
}


def estimate_openai_cost(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    input_rate, output_rate = MODEL_PRICING_PER_1M.get(model, (0.15, 0.60))
    cost = (prompt_tokens / 1_000_000) * input_rate + (completion_tokens / 1_000_000) * output_rate
    return round(cost, 6)


class LLMGenerationResult(BaseModel):
    data: dict[str, Any]
    model: str
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0
    estimated_cost_usd: float = 0.0
    attempts: int = 1
    provider: str = "openai"


class RetryableLLMError(RuntimeError):
    def __init__(self, message: str, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


class LLMProvider(ABC):
    @abstractmethod
    async def generate_structured_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        model: str,
        temperature: float = 0.2,
        max_tokens: int = 1200,
        max_retries: int = 3,
    ) -> LLMGenerationResult:
        raise NotImplementedError


class OpenAIProvider(LLMProvider):
    """Reusable OpenAI Chat Completions provider with structured JSON output and retry handling."""

    def __init__(
        self,
        api_key: str | None = None,
        base_url: str | None = None,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self.api_key = api_key or settings.openai_api_key
        self.base_url = (base_url or settings.openai_base_url).rstrip("/")
        self._http_client = http_client

    async def generate_structured_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        model: str,
        temperature: float = 0.2,
        max_tokens: int = 1200,
        max_retries: int = 3,
    ) -> LLMGenerationResult:
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY is not configured.")

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": model,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }

        last_err: Exception | None = None
        for attempt in range(1, max(1, max_retries) + 1):
            try:
                if self._http_client is not None:
                    res = await self._http_client.post(
                        f"{self.base_url}/chat/completions",
                        headers=headers,
                        json=payload,
                    )
                else:
                    async with httpx.AsyncClient(timeout=25.0) as client:
                        res = await client.post(
                            f"{self.base_url}/chat/completions",
                            headers=headers,
                            json=payload,
                        )

                if res.status_code == 429 or res.status_code >= 500:
                    raise RetryableLLMError(
                        f"OpenAI API transient HTTP {res.status_code}",
                        status_code=res.status_code,
                    )
                res.raise_for_status()
                body = res.json()
                content = body["choices"][0]["message"]["content"]
                parsed = json.loads(content)
                usage = body.get("usage", {})
                prompt_tokens = int(usage.get("prompt_tokens", 0))
                completion_tokens = int(usage.get("completion_tokens", 0))
                total_tokens = int(usage.get("total_tokens", prompt_tokens + completion_tokens))
                used_model = str(body.get("model") or model)

                return LLMGenerationResult(
                    data=parsed,
                    model=used_model,
                    prompt_tokens=prompt_tokens,
                    completion_tokens=completion_tokens,
                    total_tokens=total_tokens,
                    estimated_cost_usd=estimate_openai_cost(
                        used_model, prompt_tokens, completion_tokens
                    ),
                    attempts=attempt,
                    provider="openai",
                )
            except (RetryableLLMError, httpx.TimeoutException, httpx.NetworkError) as exc:
                last_err = exc
                if attempt == max_retries:
                    raise
                await asyncio.sleep(0.2 * (2 ** (attempt - 1)))
            except Exception as exc:
                raise exc

        assert last_err is not None
        raise last_err


class GroundedFallbackProvider(LLMProvider):
    """
    Deterministic grounded fallback used when OPENAI_API_KEY is not configured.
    Never fabricates LLM token usage or external claims.
    """

    async def generate_structured_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        model: str,
        temperature: float = 0.2,
        max_tokens: int = 1200,
        max_retries: int = 3,
    ) -> LLMGenerationResult:
        try:
            context = json.loads(user_prompt)
        except Exception:
            context = {"raw": user_prompt[:500]}

        collected = context.get("collectedData", context)
        agent_type = context.get("agentType", "AGENT")

        uncertainty = [
            "OPENAI_API_KEY is not configured; output was derived deterministically from collected database records.",
        ]
        if not collected:
            uncertainty.append("No collected records were provided for this target.")

        return LLMGenerationResult(
            data={
                "summary": f"{agent_type} analyzed {len(collected) if isinstance(collected, dict) else 1} collected data section(s).",
                "findings": collected if isinstance(collected, dict) else {"records": collected},
                "uncertainty_notes": uncertainty,
                "recommended_next_steps": [
                    "Review collected evidence before any human-approved outreach.",
                ],
                "confidence_score": 60 if collected else 20,
                "guardrails": {
                    "canSendEmails": False,
                    "canMakeExternalCommitments": False,
                },
            },
            model="grounded-deterministic-fallback",
            prompt_tokens=0,
            completion_tokens=0,
            total_tokens=0,
            estimated_cost_usd=0.0,
            attempts=1,
            provider="fallback",
        )


def get_llm_provider() -> LLMProvider:
    if settings.openai_api_key:
        return OpenAIProvider()
    return GroundedFallbackProvider()
