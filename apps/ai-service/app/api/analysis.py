import re
import time
from typing import Any

import httpx
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/v1", tags=["ai-intelligence"])


class WebsiteAuditRequest(BaseModel):
    url: str = Field(..., min_length=4, description="Target company website URL")


class WebsiteAuditResponse(BaseModel):
    url: str
    http_status: int | None
    ssl_valid: bool
    mobile_friendly: bool
    load_time_ms: int
    tech_stack: list[str]
    seo_score: int
    findings: dict[str, Any]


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


def _detect_tech_stack(html: str, headers: httpx.Headers) -> list[str]:
    stack: list[str] = []
    lower = html.lower()
    if "_next/static" in lower or "__next_data__" in lower:
        stack.append("Next.js")
    if "wp-content" in lower or "wp-includes" in lower:
        stack.append("WordPress")
    if "cdn.shopify.com" in lower:
        stack.append("Shopify")
    if "googletagmanager.com" in lower or "gtag(" in lower:
        stack.append("Google Analytics")
    if "js.hs-scripts.com" in lower or "hubspot" in lower:
        stack.append("HubSpot")
    server = headers.get("server", "").lower()
    if "cloudflare" in server:
        stack.append("Cloudflare")
    elif "nginx" in server:
        stack.append("Nginx")
    return stack


@router.post("/website/audit", response_model=WebsiteAuditResponse)
async def audit_website(payload: WebsiteAuditRequest) -> WebsiteAuditResponse:
    target_url = payload.url.strip()
    if not target_url.startswith(("http://", "https://")):
        target_url = f"https://{target_url}"

    ssl_valid = target_url.startswith("https://")
    start = time.monotonic()

    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=8.0) as client:
            resp = await client.get(
                target_url,
                headers={"User-Agent": "ClientPilotAI-Auditor/0.1"},
            )
        load_time_ms = round((time.monotonic() - start) * 1000)
        html = resp.text[:150_000]
        lower_html = html.lower()

        title_match = re.search(r"<title[^>]*>(.*?)</title>", html, re.IGNORECASE | re.DOTALL)
        title = title_match.group(1).strip() if title_match else None
        has_meta_desc = 'name="description"' in lower_html or "name='description'" in lower_html
        mobile_friendly = 'name="viewport"' in lower_html or "name='viewport'" in lower_html
        tech_stack = _detect_tech_stack(html, resp.headers)

        seo_score = 40
        if resp.status_code == 200:
            seo_score += 20
        if title:
            seo_score += 15
        if has_meta_desc:
            seo_score += 15
        if mobile_friendly:
            seo_score += 10

        return WebsiteAuditResponse(
            url=str(resp.url),
            http_status=resp.status_code,
            ssl_valid=str(resp.url).startswith("https://"),
            mobile_friendly=mobile_friendly,
            load_time_ms=load_time_ms,
            tech_stack=tech_stack,
            seo_score=min(seo_score, 100),
            findings={
                "title": title,
                "hasMetaDescription": has_meta_desc,
                "reachable": resp.status_code < 400,
            },
        )
    except Exception as exc:
        load_time_ms = round((time.monotonic() - start) * 1000)
        return WebsiteAuditResponse(
            url=target_url,
            http_status=None,
            ssl_valid=ssl_valid,
            mobile_friendly=False,
            load_time_ms=load_time_ms,
            tech_stack=[],
            seo_score=0,
            findings={"reachable": False, "error": str(exc)},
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
