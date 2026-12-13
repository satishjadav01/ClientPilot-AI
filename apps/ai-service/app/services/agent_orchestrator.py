from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, Field

from app.core.config import settings
from app.services.llm_provider import LLMProvider, get_llm_provider

FORBIDDEN_AGENT_ACTIONS = ["SEND_EMAIL", "EXTERNAL_COMMITMENT", "DISPATCH_OUTREACH"]

SAFETY_SYSTEM_SUFFIX = (
    " STRICT RULES: (1) Base your analysis ONLY on the real collectedData provided; "
    "(2) Explicitly list gaps or unverified claims in uncertainty_notes; "
    "(3) NEVER send emails, draft autonomous commitments, or claim external actions were taken; "
    "(4) Return valid JSON with keys: summary, findings, uncertainty_notes, "
    "recommended_next_steps, confidence_score."
)


class AgentDefinition(BaseModel):
    agent_type: str
    display_name: str
    description: str
    model: str = Field(default_factory=lambda: settings.openai_model)
    temperature: float = 0.2
    max_tokens: int = 1200
    max_retries: int = 3
    system_prompt: str
    forbidden_actions: list[str] = Field(default_factory=lambda: list(FORBIDDEN_AGENT_ACTIONS))
    enabled: bool = True


AGENT_DEFINITIONS: dict[str, AgentDefinition] = {
    "DISCOVERY_AGENT": AgentDefinition(
        agent_type="DISCOVERY_AGENT",
        display_name="Discovery Agent",
        description="Analyzes search results and directory records to prioritize target companies.",
        system_prompt=(
            "You are the ClientPilot Discovery Agent. Analyze collected company discovery "
            "records and search snippets to identify ICP alignment and data gaps."
            + SAFETY_SYSTEM_SUFFIX
        ),
    ),
    "BUSINESS_RESEARCH_AGENT": AgentDefinition(
        agent_type="BUSINESS_RESEARCH_AGENT",
        display_name="Business Research Agent",
        description="Synthesizes firmographic profile, industry context, and public business signals.",
        system_prompt=(
            "You are the ClientPilot Business Research Agent. Summarize verified firmographic "
            "facts, market positioning, and public signals without inventing unverified claims."
            + SAFETY_SYSTEM_SUFFIX
        ),
    ),
    "WEBSITE_AUDIT_AGENT": AgentDefinition(
        agent_type="WEBSITE_AUDIT_AGENT",
        display_name="Website Audit Agent",
        description="Interprets Playwright website audit findings, UX/SEO gaps, and accessibility issues.",
        system_prompt=(
            "You are the ClientPilot Website Audit Agent. Summarize measured website audit "
            "results, SEO/accessibility gaps, and cite observed URLs only."
            + SAFETY_SYSTEM_SUFFIX
        ),
    ),
    "CONTACT_FINDER_AGENT": AgentDefinition(
        agent_type="CONTACT_FINDER_AGENT",
        display_name="Contact Finder Agent",
        description="Evaluates discovered public business emails, phones, and decision-maker coverage.",
        system_prompt=(
            "You are the ClientPilot Contact Finder Agent. Assess discovered business contact "
            "coverage and identify missing decision-maker channels from collected records."
            + SAFETY_SYSTEM_SUFFIX
        ),
    ),
    "CONTACT_VERIFICATION_AGENT": AgentDefinition(
        agent_type="CONTACT_VERIFICATION_AGENT",
        display_name="Contact Verification Agent",
        description="Reviews email/phone verification statuses, MX/disposable flags, and risk signals.",
        system_prompt=(
            "You are the ClientPilot Contact Verification Agent. Summarize verification statuses, "
            "MX/disposable/role-based risks, and never claim SMTP guarantees deliverability."
            + SAFETY_SYSTEM_SUFFIX
        ),
    ),
    "REQUIREMENT_DETECTION_AGENT": AgentDefinition(
        agent_type="REQUIREMENT_DETECTION_AGENT",
        display_name="Requirement Detection Agent",
        description="Identifies evidence-backed software/web development requirements and hypotheses.",
        system_prompt=(
            "You are the ClientPilot Requirement Detection Agent. Separate observed facts from "
            "AI-generated hypotheses and never claim purchase intent without evidence."
            + SAFETY_SYSTEM_SUFFIX
        ),
    ),
    "LEAD_QUALIFICATION_AGENT": AgentDefinition(
        agent_type="LEAD_QUALIFICATION_AGENT",
        display_name="Lead Qualification Agent",
        description="Scores ICP fit, contactability, and technical opportunity signals for qualification.",
        system_prompt=(
            "You are the ClientPilot Lead Qualification Agent. Evaluate lead readiness based on "
            "collected scores, verified contacts, and observed development opportunities."
            + SAFETY_SYSTEM_SUFFIX
        ),
    ),
    "REPORTING_AGENT": AgentDefinition(
        agent_type="REPORTING_AGENT",
        display_name="Reporting Agent",
        description="Generates executive summaries of company intelligence, audits, and next steps.",
        system_prompt=(
            "You are the ClientPilot Reporting Agent. Compile an executive brief from collected "
            "audits, technologies, contacts, and requirements for human review."
            + SAFETY_SYSTEM_SUFFIX
        ),
    ),
}


class AgentExecuteRequest(BaseModel):
    agent_type: str
    collected_data: dict[str, Any] = Field(default_factory=dict)
    requested_action: str | None = None
    model: str | None = None
    temperature: float | None = None
    max_tokens: int | None = None
    max_retries: int | None = None


class AgentExecuteResponse(BaseModel):
    agent_type: str
    status: str  # SUCCEEDED | FAILED | BLOCKED
    output: dict[str, Any] = Field(default_factory=dict)
    model_used: str = ""
    provider: str = "openai"
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0
    estimated_cost_usd: float = 0.0
    attempts: int = 1
    error_message: str | None = None


async def execute_specialized_agent(
    payload: AgentExecuteRequest,
    provider: LLMProvider | None = None,
) -> AgentExecuteResponse:
    if payload.agent_type not in AGENT_DEFINITIONS:
        return AgentExecuteResponse(
            agent_type=payload.agent_type,
            status="FAILED",
            error_message=f"Unknown agent_type '{payload.agent_type}'.",
        )

    if payload.requested_action and payload.requested_action.upper() in FORBIDDEN_AGENT_ACTIONS:
        return AgentExecuteResponse(
            agent_type=payload.agent_type,
            status="BLOCKED",
            error_message=(
                f"Action '{payload.requested_action}' is forbidden: agents cannot independently "
                "send emails or make external commitments."
            ),
        )

    defn = AGENT_DEFINITIONS[payload.agent_type]
    llm = provider or get_llm_provider()

    user_prompt = json.dumps(
        {
            "agentType": payload.agent_type,
            "collectedData": payload.collected_data,
        },
        default=str,
    )

    try:
        gen = await llm.generate_structured_json(
            system_prompt=defn.system_prompt,
            user_prompt=user_prompt,
            model=payload.model or defn.model,
            temperature=payload.temperature if payload.temperature is not None else defn.temperature,
            max_tokens=payload.max_tokens or defn.max_tokens,
            max_retries=payload.max_retries or defn.max_retries,
        )
        output = dict(gen.data)
        output["guardrails"] = {
            "canSendEmails": False,
            "canMakeExternalCommitments": False,
        }
        output.setdefault("uncertainty_notes", [])
        output.setdefault("recommended_next_steps", [])

        return AgentExecuteResponse(
            agent_type=payload.agent_type,
            status="SUCCEEDED",
            output=output,
            model_used=gen.model,
            provider=gen.provider,
            prompt_tokens=gen.prompt_tokens,
            completion_tokens=gen.completion_tokens,
            total_tokens=gen.total_tokens,
            estimated_cost_usd=gen.estimated_cost_usd,
            attempts=gen.attempts,
        )
    except Exception as exc:
        return AgentExecuteResponse(
            agent_type=payload.agent_type,
            status="FAILED",
            model_used=payload.model or defn.model,
            error_message=str(exc),
        )
