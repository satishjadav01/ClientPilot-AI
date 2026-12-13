from typing import Any

import httpx
from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services.requirement_detector import (
    RequirementDetectionRequest,
    RequirementDetectionResponse,
    detect_development_requirements,
)
from app.services.safe_browsing import (
    MAX_PAGE_SIZE_BYTES,
    MAX_REDIRECTS,
    UnsafeUrlError,
    validate_public_url,
)
from app.services.tech_detector import (
    DetectedTechnology,
    TechOpportunity,
    detect_website_technologies,
    generate_tech_opportunities,
)
from app.services.website_analyzer import (
    WebsiteAnalysisResult,
    analyze_website_with_playwright,
)

router = APIRouter(prefix="/api/v1", tags=["ai-intelligence"])


class WebsiteAuditRequest(BaseModel):
    url: str = Field(..., min_length=4, description="Target company website URL")
    capture_screenshot: bool = Field(
        default=True,
        description="Capture viewport screenshot when permitted and reachable",
    )


class ValidateUrlRequest(BaseModel):
    url: str = Field(..., min_length=1)


class TechDetectionResponse(BaseModel):
    url: str
    status: str
    technologies: list[DetectedTechnology] = Field(default_factory=list)
    opportunities: list[TechOpportunity] = Field(default_factory=list)
    error_message: str | None = None


class LeadScoringRequest(BaseModel):
    company_name: str
    country: str
    industry: str
    target_countries: list[str] = Field(default_factory=list)
    target_industries: list[str] = Field(default_factory=list)
    has_verified_email: bool = False
    has_phone: bool = False
    ssl_valid: bool = True
    seo_score: int | None = None


class LeadScoringResponse(BaseModel):
    overall_score: int
    icp_fit_score: int
    intent_score: int
    contactability_score: int
    rationale: str
    scored_by_model: str


@router.post("/website/validate-url")
async def validate_website_url(payload: ValidateUrlRequest) -> dict[str, Any]:
    try:
        validated = validate_public_url(payload.url)
        return {
            "allowed": True,
            "url": validated.url,
            "hostname": validated.hostname,
            "scheme": validated.scheme,
        }
    except UnsafeUrlError as exc:
        return {
            "allowed": False,
            "url": payload.url,
            "reason": str(exc),
        }


@router.post("/website/audit", response_model=WebsiteAnalysisResult)
async def audit_website(payload: WebsiteAuditRequest) -> WebsiteAnalysisResult:
    return await analyze_website_with_playwright(
        payload.url,
        capture_screenshot=payload.capture_screenshot,
    )


@router.post("/website/detect-tech", response_model=TechDetectionResponse)
async def detect_website_tech(payload: ValidateUrlRequest) -> TechDetectionResponse:
    try:
        validated = validate_public_url(payload.url)
    except UnsafeUrlError as exc:
        return TechDetectionResponse(
            url=payload.url,
            status="BLOCKED",
            error_message=str(exc),
        )

    try:
        async with httpx.AsyncClient(
            follow_redirects=True,
            max_redirects=MAX_REDIRECTS,
            timeout=10.0,
        ) as client:
            res = await client.get(
                validated.url,
                headers={"User-Agent": "ClientPilotAI-TechDetector/1.0"},
            )
        final_url = str(res.url)
        validate_public_url(final_url)
        html = res.text[:MAX_PAGE_SIZE_BYTES]
        headers = {k: v for k, v in res.headers.items()}
        technologies = await detect_website_technologies(
            html=html,
            headers=headers,
            url=final_url,
        )
        opportunities = generate_tech_opportunities(technologies)
        return TechDetectionResponse(
            url=final_url,
            status="COMPLETED",
            technologies=technologies,
            opportunities=opportunities,
        )
    except UnsafeUrlError as exc:
        return TechDetectionResponse(
            url=payload.url,
            status="BLOCKED",
            error_message=str(exc),
        )
    except Exception as exc:
        return TechDetectionResponse(
            url=validated.url,
            status="FAILED",
            error_message=str(exc),
        )


@router.post("/requirements/detect", response_model=RequirementDetectionResponse)
async def detect_requirements(payload: RequirementDetectionRequest) -> RequirementDetectionResponse:
    return detect_development_requirements(payload)


@router.post("/leads/score", response_model=LeadScoringResponse)
async def score_lead(payload: LeadScoringRequest) -> LeadScoringResponse:
    country_match = (
        not payload.target_countries
        or payload.country.lower() in {c.lower() for c in payload.target_countries}
    )
    industry_match = (
        not payload.target_industries
        or payload.industry.lower() in {i.lower() for i in payload.target_industries}
    )

    icp_fit = 30
    if country_match:
        icp_fit += 35
    if industry_match:
        icp_fit += 35

    contactability = 20
    if payload.has_verified_email:
        contactability += 50
    if payload.has_phone:
        contactability += 30

    intent = 40
    if payload.ssl_valid:
        intent += 20
    if payload.seo_score is not None and payload.seo_score < 70:
        intent += 25  # Improvement opportunity signal

    overall = round((icp_fit * 0.45) + (contactability * 0.35) + (intent * 0.20))

    reasons: list[str] = []
    if country_match:
        reasons.append(f"matches target country ({payload.country})")
    if industry_match:
        reasons.append(f"matches target industry ({payload.industry})")
    if payload.has_verified_email:
        reasons.append("has verified business email")
    if payload.has_phone:
        reasons.append("has direct phone")

    rationale = (
        f"{payload.company_name} scored {overall}/100: " + ", ".join(reasons)
        if reasons
        else f"{payload.company_name} scored {overall}/100 based on baseline ICP criteria."
    )

    return LeadScoringResponse(
        overall_score=min(overall, 100),
        icp_fit_score=min(icp_fit, 100),
        intent_score=min(intent, 100),
        contactability_score=min(contactability, 100),
        rationale=rationale,
        scored_by_model="heuristic-icp-v1",
    )
