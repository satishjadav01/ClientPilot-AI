from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, Field

from app.core.config import settings
from app.services.llm_provider import LLMProvider, OpenAIProvider

USER_SKILLS = [
    "HTML",
    "CSS",
    "JavaScript",
    "React.js",
    "Next.js",
    "Node.js",
    "Python",
    "PostgreSQL",
    "MongoDB",
]


class SkillAlignment(BaseModel):
    requirement: str
    matched_skills: list[str]
    service_offered: str
    fit_level: str  # HIGH | MEDIUM | LOW


class CompanyResearchRequest(BaseModel):
    company_name: str
    domain: str
    website_url: str
    industry: str
    country: str
    description: str | None = None
    technologies: list[dict[str, Any]] = Field(default_factory=list)
    website_audits: list[dict[str, Any]] = Field(default_factory=list)
    detected_requirements: list[dict[str, Any]] = Field(default_factory=list)
    public_snippets: list[dict[str, Any]] = Field(default_factory=list)


class CompanyResearchResponse(BaseModel):
    company_summary: str
    business_model: str
    industry: str
    products_and_services: list[str] = Field(default_factory=list)
    target_customers: list[str] = Field(default_factory=list)
    technology_signals: list[str] = Field(default_factory=list)
    advertised_projects: list[str] = Field(default_factory=list)
    hiring_signals: list[str] = Field(default_factory=list)
    business_opportunities: list[str] = Field(default_factory=list)
    software_requirements: list[str] = Field(default_factory=list)
    relevant_services: list[str] = Field(default_factory=list)
    skill_alignment: list[SkillAlignment] = Field(default_factory=list)
    skill_match_score: int = 0
    evidence_urls: list[str] = Field(default_factory=list)
    research_confidence: int = 50
    uncertainty_notes: list[str] = Field(default_factory=list)
    model_used: str = "grounded-research-v1"
    total_tokens: int = 0
    estimated_cost_usd: float = 0.0


def match_requirements_to_skills(requirements: list[str]) -> tuple[list[SkillAlignment], int]:
    """Compare company software requirements against the user's core development skills."""
    alignments: list[SkillAlignment] = []
    for req in requirements:
        lower = req.lower()
        matched: list[str] = []
        service = "Custom Full-Stack Web Development"

        if any(k in lower for k in ("website", "redesign", "mobile", "responsive", "landing", "ui", "frontend")):
            matched.extend(["HTML", "CSS", "JavaScript", "React.js", "Next.js"])
            service = "Responsive Website & Next.js Frontend Modernization"
        if any(k in lower for k in ("e-commerce", "ecommerce", "store", "checkout")):
            matched.extend(["Next.js", "React.js", "Node.js", "PostgreSQL"])
            service = "Custom E-commerce Storefront & Checkout Integration"
        if any(k in lower for k in ("crm", "erp", "saas", "dashboard", "portal", "admin")):
            matched.extend(["React.js", "Next.js", "Node.js", "PostgreSQL"])
            service = "SaaS / Admin Dashboard & CRM/ERP Application Development"
        if any(k in lower for k in ("api", "integration", "automation", "workflow")):
            matched.extend(["Node.js", "Python", "PostgreSQL"])
            service = "API Integration & Python/Node.js Workflow Automation"
        if any(k in lower for k in ("database", "booking", "catalog", "directory", "analytics")):
            matched.extend(["PostgreSQL", "MongoDB", "Node.js", "Python"])
            service = "Database-Driven Web Application (PostgreSQL / MongoDB)"
        if any(k in lower for k in ("performance", "seo", "speed")):
            matched.extend(["HTML", "CSS", "JavaScript", "Next.js"])
            service = "Core Web Vitals & Technical SEO Optimization"

        if not matched:
            matched = ["HTML", "CSS", "JavaScript", "React.js", "Node.js"]

        unique_matched = [s for s in USER_SKILLS if s in set(matched)]
        fit_level = "HIGH" if len(unique_matched) >= 4 else "MEDIUM" if len(unique_matched) >= 2 else "LOW"
        alignments.append(
            SkillAlignment(
                requirement=req,
                matched_skills=unique_matched,
                service_offered=service,
                fit_level=fit_level,
            )
        )

    if not alignments:
        return [], 0

    high_count = sum(1 for a in alignments if a.fit_level == "HIGH")
    score = min(95, round(55 + (high_count / len(alignments)) * 40))
    return alignments, score


def _build_grounded_research(payload: CompanyResearchRequest) -> CompanyResearchResponse:
    tech_signals = [
        f"{t.get('name')} ({t.get('confidence', 'MEDIUM')})"
        for t in payload.technologies
        if isinstance(t, dict) and t.get("name")
    ]

    hiring_signals: list[str] = []
    advertised_projects: list[str] = []
    evidence_urls: list[str] = [payload.website_url]

    for snip in payload.public_snippets:
        title = str(snip.get("title", ""))
        text = str(snip.get("snippet", ""))
        src = str(snip.get("source_url", ""))
        if src and src not in evidence_urls:
            evidence_urls.append(src)
        combined = f"{title} {text}".lower()
        if any(k in combined for k in ("hiring", "career", "developer", "engineer", "job")):
            hiring_signals.append(f"{title}: {text[:160]}".strip(": "))
        if any(k in combined for k in ("project", "launch", "platform", "redesign", "portal", "app")):
            advertised_projects.append(f"{title}: {text[:160]}".strip(": "))

    software_reqs = [
        str(r.get("title"))
        for r in payload.detected_requirements
        if isinstance(r, dict) and r.get("title")
    ]
    for r in payload.detected_requirements:
        src = r.get("sourceUrl") or r.get("source_url")
        if src and str(src) not in evidence_urls:
            evidence_urls.append(str(src))

    if not software_reqs and payload.website_audits:
        latest = payload.website_audits[0]
        if latest.get("mobileFriendly") is False:
            software_reqs.append("Mobile-Responsive Layout Improvements")
        if not latest.get("sslValid"):
            software_reqs.append("HTTPS / SSL Security Modernization")

    alignments, match_score = match_requirements_to_skills(software_reqs)
    relevant_services = list(dict.fromkeys(a.service_offered for a in alignments))

    uncertainty: list[str] = []
    if not payload.description:
        uncertainty.append("Company description not yet populated; business model inferred from industry and website.")
    if not hiring_signals:
        uncertainty.append("No public hiring signals found in collected search snippets.")
    if not software_reqs:
        uncertainty.append("No concrete software requirements detected yet; run Website Audit and Requirement Detection first.")

    confidence = 35
    if payload.description:
        confidence += 15
    if payload.website_audits:
        confidence += 15
    if payload.technologies:
        confidence += 10
    if payload.detected_requirements:
        confidence += 15
    if payload.public_snippets:
        confidence += 10

    business_model = (
        f"Commercial {payload.industry} business operating at {payload.domain}"
        + (f" ({payload.description[:140]})" if payload.description else "")
    )
    summary = (
        f"{payload.company_name} ({payload.domain}) is a {payload.industry} company based in "
        f"{payload.country}. Collected {len(payload.technologies)} technology signal(s), "
        f"{len(payload.website_audits)} website audit(s), and {len(software_reqs)} requirement(s)."
    )

    return CompanyResearchResponse(
        company_summary=summary,
        business_model=business_model,
        industry=payload.industry,
        products_and_services=[f"{payload.industry} products/services via {payload.domain}"],
        target_customers=[f"{payload.industry} buyers in {payload.country}"],
        technology_signals=tech_signals,
        advertised_projects=advertised_projects,
        hiring_signals=hiring_signals,
        business_opportunities=relevant_services or ["Website Audit & Technical Discovery"],
        software_requirements=software_reqs,
        relevant_services=relevant_services,
        skill_alignment=alignments,
        skill_match_score=match_score,
        evidence_urls=evidence_urls,
        research_confidence=min(95, confidence),
        uncertainty_notes=uncertainty,
        model_used="grounded-research-v1",
        total_tokens=0,
        estimated_cost_usd=0.0,
    )


async def run_company_research_agent(
    payload: CompanyResearchRequest,
    provider: LLMProvider | None = None,
) -> CompanyResearchResponse:
    baseline = _build_grounded_research(payload)
    llm = provider or (OpenAIProvider() if settings.openai_api_key else None)
    if llm is None:
        return baseline

    system_prompt = (
        "You are the ClientPilot AI Company Research Agent. Using ONLY the collected company, "
        "audit, technology, and public snippet data provided, produce a structured JSON research report "
        "with keys: company_summary, business_model, products_and_services (list), target_customers (list), "
        "business_opportunities (list), uncertainty_notes (list), research_confidence (0-100). "
        "Do NOT invent facts not present in the input and do NOT claim external commitments."
    )
    user_prompt = json.dumps(
        {
            "company": {
                "name": payload.company_name,
                "domain": payload.domain,
                "industry": payload.industry,
                "country": payload.country,
                "description": payload.description,
            },
            "technologies": payload.technologies[:15],
            "audits": payload.website_audits[:2],
            "requirements": payload.detected_requirements[:10],
            "publicSnippets": payload.public_snippets[:10],
            "userSkills": USER_SKILLS,
        },
        default=str,
    )

    try:
        gen = await llm.generate_structured_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            model=settings.openai_model,
            temperature=0.2,
            max_tokens=1400,
        )
        data = gen.data
        return CompanyResearchResponse(
            company_summary=str(data.get("company_summary") or baseline.company_summary),
            business_model=str(data.get("business_model") or baseline.business_model),
            industry=payload.industry,
            products_and_services=[str(x) for x in data.get("products_and_services", baseline.products_and_services)],
            target_customers=[str(x) for x in data.get("target_customers", baseline.target_customers)],
            technology_signals=baseline.technology_signals,
            advertised_projects=baseline.advertised_projects,
            hiring_signals=baseline.hiring_signals,
            business_opportunities=[str(x) for x in data.get("business_opportunities", baseline.business_opportunities)],
            software_requirements=baseline.software_requirements,
            relevant_services=baseline.relevant_services,
            skill_alignment=baseline.skill_alignment,
            skill_match_score=baseline.skill_match_score,
            evidence_urls=baseline.evidence_urls,
            research_confidence=int(data.get("research_confidence", baseline.research_confidence)),
            uncertainty_notes=[str(x) for x in data.get("uncertainty_notes", baseline.uncertainty_notes)],
            model_used=gen.model,
            total_tokens=gen.total_tokens,
            estimated_cost_usd=gen.estimated_cost_usd,
        )
    except Exception:
        return baseline
