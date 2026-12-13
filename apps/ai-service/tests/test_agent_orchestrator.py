import asyncio
import json
from unittest.mock import AsyncMock

import httpx
from fastapi.testclient import TestClient

from app.main import app
from app.services.agent_orchestrator import (
    AGENT_DEFINITIONS,
    AgentExecuteRequest,
    execute_specialized_agent,
)
from app.services.llm_provider import OpenAIProvider


def test_all_8_specialized_agents_are_registered():
    expected = {
        "DISCOVERY_AGENT",
        "BUSINESS_RESEARCH_AGENT",
        "WEBSITE_AUDIT_AGENT",
        "CONTACT_FINDER_AGENT",
        "CONTACT_VERIFICATION_AGENT",
        "REQUIREMENT_DETECTION_AGENT",
        "LEAD_QUALIFICATION_AGENT",
        "REPORTING_AGENT",
    }
    assert set(AGENT_DEFINITIONS.keys()) == expected
    for defn in AGENT_DEFINITIONS.values():
        assert "SEND_EMAIL" in defn.forbidden_actions
        assert "EXTERNAL_COMMITMENT" in defn.forbidden_actions


def test_blocks_forbidden_email_or_external_commitment_actions():
    res = asyncio.run(
        execute_specialized_agent(
            AgentExecuteRequest(
                agent_type="REPORTING_AGENT",
                requested_action="SEND_EMAIL",
                collected_data={"company": {"name": "Acme"}},
            )
        )
    )
    assert res.status == "BLOCKED"
    assert "forbidden" in (res.error_message or "").lower()


def test_openai_provider_abstraction_tracks_tokens_cost_and_retries():
    calls = 0

    async def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            return httpx.Response(429, json={"error": "rate_limit"})
        return httpx.Response(
            200,
            json={
                "model": "gpt-4o-mini",
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "summary": "Acme has 2 verified contacts.",
                                    "findings": {"verifiedContacts": 2},
                                    "uncertainty_notes": ["No Lighthouse score measured."],
                                    "recommended_next_steps": ["Human review recommended."],
                                    "confidence_score": 82,
                                }
                            )
                        }
                    }
                ],
                "usage": {
                    "prompt_tokens": 200,
                    "completion_tokens": 100,
                    "total_tokens": 300,
                },
            },
        )

    transport = httpx.MockTransport(handler)

    async def run_test():
        async with httpx.AsyncClient(transport=transport) as client:
            provider = OpenAIProvider(api_key="test-key", http_client=client)
            return await execute_specialized_agent(
                AgentExecuteRequest(
                    agent_type="CONTACT_VERIFICATION_AGENT",
                    collected_data={"contacts": [{"id": "c1", "status": "VERIFIED"}]},
                ),
                provider=provider,
            )

    res = asyncio.run(run_test())
    assert res.status == "SUCCEEDED"
    assert res.attempts == 2
    assert res.prompt_tokens == 200
    assert res.completion_tokens == 100
    assert res.total_tokens == 300
    assert res.estimated_cost_usd > 0
    assert res.output["guardrails"]["canSendEmails"] is False
    assert res.output["guardrails"]["canMakeExternalCommitments"] is False


def test_fastapi_agent_endpoints():
    client = TestClient(app)
    cfg_res = client.get("/api/v1/agents/configs")
    assert cfg_res.status_code == 200
    assert len(cfg_res.json()) == 8

    exec_res = client.post(
        "/api/v1/agents/execute",
        json={
            "agent_type": "BUSINESS_RESEARCH_AGENT",
            "collected_data": {"company": {"name": "Acme", "country": "US"}},
        },
    )
    assert exec_res.status_code == 200
    body = exec_res.json()
    assert body["status"] == "SUCCEEDED"
    assert body["output"]["guardrails"]["canSendEmails"] is False
