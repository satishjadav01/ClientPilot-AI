from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, Field

from app.core.config import settings
from app.services.llm_provider import LLMProvider, OpenAIProvider

OFFERED_SERVICES = [
    "Business website development",
    "Website redesign",
    "React and Next.js applications",
    "Node.js backend development",
    "REST API development",
    "CRM and admin dashboards",
    "E-commerce applications",
    "Database-driven software",
    "SaaS MVP development",
]


class RecommendationRequest(BaseModel):
    company_name: str
    domain: str
    website_url: str
    industry: str
    country: str
    lead_score: int | None = None
    verified_contact_available: bool = False
    website_audits: list[dict[str, Any]] = Field(default_factory=list)
    technologies: list[dict[str, Any]] = Field(default_factory=list)
    detected_requirements: list[dict[str, Any]] = Field(default_factory=list)
    research_reports: list[dict[str, Any]] = Field(default_factory=list)


class ClientRecommendationItem(BaseModel):
    why_potential_client: str
    potential_problem: str
    recommended_service: str
    proposed_technical_solution: str
    estimated_complexity: str  # LOW | MEDIUM | HIGH
    relevant_skills: list[str]
    supporting_evidence: list[str]
    evidence_urls: list[str]
    suggested_first_contact_approach: str
    model_used: str = "grounded-recommender-v1"


class RecommendationResponse(BaseModel):
    company_name: str
    recommendations: list[ClientRecommendationItem] = Field(default_factory=list)
    disclaimer: str = (
        "Recommendations are grounded strictly in observed evidence. No company requirements, "
        "budgets, or project deadlines have been invented."
    )


def _map_requirement_to_recommendation(
    payload: RecommendationRequest,
    req: dict[str, Any],
) -> ClientRecommendationItem | None:
    facts = [str(f) for f in req.get("observedFacts", req.get("observed_facts", [])) if f]
    src_url = str(req.get("sourceUrl") or req.get("source_url") or payload.website_url).strip()
    if not facts or not src_url:
        return None

    category = str(req.get("category", "")).upper()
    title = str(req.get("title", "Technical improvement"))

    service = "React and Next.js applications"
    solution = "Build a modular Next.js and Node.js application tailored to the observed gap."
    complexity = "MEDIUM"
    skills = ["HTML", "CSS", "JavaScript", "React.js", "Next.js"]

    if category == "NEW_WEBSITE":
        service = "Business website development"
        solution = "Design and deploy a responsive, SEO-ready business website using Next.js, HTML, CSS, and HTTPS."
        complexity = "LOW"
        skills = ["HTML", "CSS", "JavaScript", "React.js", "Next.js"]
    elif category in ("WEBSITE_REDESIGN", "MOBILE_RESPONSIVE_IMPROVEMENTS", "WEBSITE_PERFORMANCE_IMPROVEMENTS"):
        service = "Website redesign"
        solution = "Modernize frontend layout with responsive CSS breakpoints, Next.js SSR/SSG, and optimized asset delivery."
        complexity = "MEDIUM" if category == "WEBSITE_REDESIGN" else "LOW"
        skills = ["HTML", "CSS", "JavaScript", "React.js", "Next.js"]
    elif category == "ECOMMERCE_DEVELOPMENT":
        service = "E-commerce applications"
        solution = "Implement a high-conversion React/Next.js storefront backed by Node.js APIs and PostgreSQL order persistence."
        complexity = "HIGH"
        skills = ["React.js", "Next.js", "Node.js", "PostgreSQL"]
    elif category in ("CRM_DEVELOPMENT", "ERP_DEVELOPMENT", "ADMIN_DASHBOARD"):
        service = "CRM and admin dashboards"
        solution = "Build a role-based React/Next.js admin and CRM dashboard with Node.js REST APIs and PostgreSQL."
        complexity = "HIGH"
        skills = ["React.js", "Next.js", "Node.js", "PostgreSQL"]
    elif category == "SAAS_DEVELOPMENT":
        service = "SaaS MVP development"
        solution = "Architect a multi-tenant SaaS MVP using Next.js, Node.js/Python services, and PostgreSQL."
        complexity = "HIGH"
        skills = ["React.js", "Next.js", "Node.js", "Python", "PostgreSQL"]
    elif category in ("API_INTEGRATION", "AUTOMATION_SYSTEMS"):
        service = "REST API development"
        solution = "Develop clean REST API endpoints and webhook/automation workers in Node.js or Python."
        complexity = "MEDIUM"
        skills = ["Node.js", "Python", "PostgreSQL"]
    elif category == "DATABASE_DRIVEN_APPLICATIONS":
        service = "Database-driven software"
        solution = "Build a structured PostgreSQL or MongoDB data model exposed via Node.js/Python APIs and a React UI."
        complexity = "MEDIUM"
        skills = ["Node.js", "Python", "PostgreSQL", "MongoDB", "React.js"]

    why = (
        f"{payload.company_name} ({payload.industry}, {payload.country}) shows observed evidence "
        f"related to '{title}'"
        + (f" with a lead quality score of {payload.lead_score}/100." if payload.lead_score is not None else ".")
    )
    problem = f"Observed signal ({title}): {facts[0]}"
    approach = (
        "Share a concise, non-intrusive summary of the observed technical findings from their public "
        "website and offer a brief optional walkthrough—without assuming budget or timeline."
    )

    return ClientRecommendationItem(
        why_potential_client=why,
        potential_problem=problem,
        recommended_service=service,
        proposed_technical_solution=solution,
        estimated_complexity=complexity,
        relevant_skills=skills,
        supporting_evidence=facts,
        evidence_urls=[src_url],
        suggested_first_contact_approach=approach,
    )


async def generate_client_recommendations(
    payload: RecommendationRequest,
    provider: LLMProvider | None = None,
) -> RecommendationResponse:
    """
    Generate personalized, evidence-backed service recommendations for a qualified company.
    Never invents company requirements, budgets, or project deadlines.
    """
    items: list[ClientRecommendationItem] = []

    for req in payload.detected_requirements[:5]:
        mapped = _map_requirement_to_recommendation(payload, req)
        if mapped:
            items.append(mapped)

    # Fallback to observed website audit issues if no DetectedRequirement rows exist yet
    if not items and payload.website_audits:
        audit = payload.website_audits[0]
        issues = audit.get("issues") or []
        audit_url = str(audit.get("url") or payload.website_url)
        if issues:
            first_issue = issues[0]
            issue_title = str(first_issue.get("title", "Website issue"))
            issue_desc = str(first_issue.get("description", "Observed during website audit."))
            items.append(
                ClientRecommendationItem(
                    why_potential_client=(
                        f"{payload.company_name} has a reachable public presence at {audit_url} "
                        "with specific technical gaps observed during automated audit."
                    ),
                    potential_problem=f"{issue_title}: {issue_desc}",
                    recommended_service="Website redesign",
                    proposed_technical_solution=(
                        "Address the audited UX/SEO/security gaps using responsive HTML/CSS and Next.js."
                    ),
                    estimated_complexity="MEDIUM",
                    relevant_skills=["HTML", "CSS", "JavaScript", "React.js", "Next.js"],
                    supporting_evidence=[f"Website audit observed: {issue_title} — {issue_desc}"],
                    evidence_urls=[audit_url],
                    suggested_first_contact_approach=(
                        "Send a brief, helpful note highlighting the specific observed website audit "
                        "finding and offering a quick technical summary."
                    ),
                )
            )

    if not items:
        return RecommendationResponse(
            company_name=payload.company_name,
            recommendations=[],
        )

    llm = provider or (OpenAIProvider() if settings.openai_api_key else None)
    if llm is not None:
        try:
            system_prompt = (
                "You are the ClientPilot AI Client Recommendation Engine. Refine the wording of "
                "these evidence-backed recommendations into JSON {recommendations: [{why_potential_client, "
                "potential_problem, proposed_technical_solution, suggested_first_contact_approach}]}. "
                "STRICTLY NEVER invent requirements, budgets, or project deadlines."
            )
            user_prompt = json.dumps(
                {
                    "company": payload.company_name,
                    "offeredServices": OFFERED_SERVICES,
                    "draftRecommendations": [i.model_dump() for i in items],
                },
                default=str,
            )
            gen = await llm.generate_structured_json(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                model=settings.openai_model,
                temperature=0.2,
                max_tokens=1200,
            )
            refined = gen.data.get("recommendations", [])
            for idx, item in enumerate(items):
                if idx < len(refined) and isinstance(refined[idx], dict):
                    r = refined[idx]
                    item.why_potential_client = str(r.get("why_potential_client") or item.why_potential_client)
                    item.potential_problem = str(r.get("potential_problem") or item.potential_problem)
                    item.proposed_technical_solution = str(
                        r.get("proposed_technical_solution") or item.proposed_technical_solution
                    )
                    item.suggested_first_contact_approach = str(
                        r.get("suggested_first_contact_approach") or item.suggested_first_contact_approach
                    )
                    item.model_used = gen.model
        except Exception:
            pass

    return RecommendationResponse(
        company_name=payload.company_name,
        recommendations=items,
    )
