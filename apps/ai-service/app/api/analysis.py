from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services.safe_browsing import UnsafeUrlError, validate_public_url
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
