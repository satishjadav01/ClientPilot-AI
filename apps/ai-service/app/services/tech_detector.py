from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import httpx
from pydantic import BaseModel, Field

from app.core.config import settings


class DetectedTechnology(BaseModel):
    name: str
    category: str
    source: str
    confidence: str  # HIGH | MEDIUM | LOW
    confidence_score: int
    indicator_only: bool = False
    note: str | None = None
    detected_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class TechOpportunity(BaseModel):
    category: str
    title: str
    impact: str  # HIGH | MEDIUM | LOW
    recommendation: str


SERVER_SIDE_DISCLAIMER = (
    "Indicator only; server-side technology is not confirmed from frontend HTML alone."
)


def _add_tech(
    registry: dict[tuple[str, str], DetectedTechnology],
    *,
    name: str,
    category: str,
    source: str,
    confidence: str,
    confidence_score: int,
    indicator_only: bool = False,
    note: str | None = None,
    detected_at: str,
) -> None:
    key = (name, source)
    if key not in registry:
        registry[key] = DetectedTechnology(
            name=name,
            category=category,
            source=source,
            confidence=confidence,
            confidence_score=confidence_score,
            indicator_only=indicator_only,
            note=note,
            detected_at=detected_at,
        )


def detect_technologies_from_signals(
    *,
    html: str,
    headers: dict[str, str] | None = None,
    url: str = "",
) -> list[DetectedTechnology]:
    """
    Detect publicly observable frontend frameworks, CMS, e-commerce, analytics,
    CDN, and server/cloud indicators. Never claims server-side technologies are
    confirmed based solely on frontend HTML.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    lower_html = html.lower()
    lower_headers = {k.lower(): str(v).lower() for k, v in (headers or {}).items()}
    registry: dict[tuple[str, str], DetectedTechnology] = {}

    # 1. Frontend Frameworks
    if "_next/static" in lower_html or "__next_data__" in lower_html or "/_next/" in lower_html:
        _add_tech(
            registry,
            name="Next.js",
            category="Frontend Framework",
            source="html_dom",
            confidence="HIGH",
            confidence_score=95,
            detected_at=now_iso,
        )
    if (
        "data-reactroot" in lower_html
        or "__react_devtools_global_hook__" in lower_html
        or "react-dom" in lower_html
        or "_next/static" in lower_html
    ):
        _add_tech(
            registry,
            name="React",
            category="Frontend Framework",
            source="html_dom",
            confidence="HIGH" if ("data-reactroot" in lower_html or "react-dom" in lower_html) else "MEDIUM",
            confidence_score=90 if ("data-reactroot" in lower_html or "react-dom" in lower_html) else 75,
            detected_at=now_iso,
        )
    if "__vue__" in lower_html or "data-v-" in lower_html or "vue.runtime" in lower_html or "vue.global" in lower_html:
        _add_tech(
            registry,
            name="Vue",
            category="Frontend Framework",
            source="html_dom",
            confidence="HIGH" if ("data-v-" in lower_html or "__vue__" in lower_html) else "MEDIUM",
            confidence_score=88,
            detected_at=now_iso,
        )
    if "ng-version=" in lower_html or "ng-app" in lower_html or "_ngcontent-" in lower_html:
        _add_tech(
            registry,
            name="Angular",
            category="Frontend Framework",
            source="html_dom",
            confidence="HIGH",
            confidence_score=92,
            detected_at=now_iso,
        )

    # 2. CMS & E-commerce
    if "wp-content/" in lower_html or "wp-includes/" in lower_html or 'content="wordpress' in lower_html:
        _add_tech(
            registry,
            name="WordPress",
            category="CMS",
            source="html_dom",
            confidence="HIGH",
            confidence_score=95,
            detected_at=now_iso,
        )
    if "cdn.shopify.com" in lower_html or "shopify.theme" in lower_html or "x-shopid" in lower_headers:
        _add_tech(
            registry,
            name="Shopify",
            category="E-commerce",
            source="http_headers" if "x-shopid" in lower_headers else "html_dom",
            confidence="HIGH",
            confidence_score=95,
            detected_at=now_iso,
        )
    if "woocommerce" in lower_html:
        _add_tech(
            registry,
            name="WooCommerce",
            category="E-commerce",
            source="html_dom",
            confidence="HIGH",
            confidence_score=90,
            detected_at=now_iso,
        )

    # 3. Server-side indicators (ONLY from HTTP headers or explicit URL/cookie hints, NEVER claimed confirmed from HTML alone)
    x_powered_by = lower_headers.get("x-powered-by", "")
    server_header = lower_headers.get("server", "")
    set_cookie = lower_headers.get("set-cookie", "")

    if "express" in x_powered_by or "next.js" in x_powered_by or "node" in server_header:
        _add_tech(
            registry,
            name="Node.js (Indicator)",
            category="Backend Indicator",
            source="http_headers",
            confidence="MEDIUM",
            confidence_score=65,
            indicator_only=True,
            note="Runtime indicator from HTTP response headers; not confirmed from frontend HTML.",
            detected_at=now_iso,
        )

    if "php" in x_powered_by or "phpsessid" in set_cookie:
        _add_tech(
            registry,
            name="PHP (Indicator)",
            category="Backend Indicator",
            source="http_headers",
            confidence="MEDIUM",
            confidence_score=65,
            indicator_only=True,
            note="Runtime indicator from HTTP headers/cookies; not confirmed from frontend HTML.",
            detected_at=now_iso,
        )
    elif ".php" in lower_html or ".php" in url.lower():
        _add_tech(
            registry,
            name="PHP (Indicator)",
            category="Backend Indicator",
            source="html_links",
            confidence="LOW",
            confidence_score=35,
            indicator_only=True,
            note=SERVER_SIDE_DISCLAIMER,
            detected_at=now_iso,
        )

    # 4. Cloud Hosting Indicators
    if "x-vercel-id" in lower_headers or "vercel" in server_header:
        _add_tech(
            registry,
            name="Vercel (Cloud Hosting)",
            category="Cloud Hosting",
            source="http_headers",
            confidence="HIGH",
            confidence_score=90,
            indicator_only=True,
            note="Hosting indicator derived from HTTP response headers.",
            detected_at=now_iso,
        )
    if "x-nf-request-id" in lower_headers or "netlify" in server_header:
        _add_tech(
            registry,
            name="Netlify (Cloud Hosting)",
            category="Cloud Hosting",
            source="http_headers",
            confidence="HIGH",
            confidence_score=90,
            indicator_only=True,
            note="Hosting indicator derived from HTTP response headers.",
            detected_at=now_iso,
        )
    if (
        "x-amz-request-id" in lower_headers
        or "x-amz-cf-id" in lower_headers
        or "amazons3" in server_header
        or "amazonaws.com" in lower_html
    ):
        _add_tech(
            registry,
            name="AWS (Cloud Hosting)",
            category="Cloud Hosting",
            source="http_headers" if ("x-amz-request-id" in lower_headers or "x-amz-cf-id" in lower_headers) else "html_assets",
            confidence="MEDIUM",
            confidence_score=70,
            indicator_only=True,
            note="Cloud hosting indicator from AWS headers or asset URLs.",
            detected_at=now_iso,
        )
    if "x-goog-" in " ".join(lower_headers.keys()) or "storage.googleapis.com" in lower_html:
        _add_tech(
            registry,
            name="Google Cloud (Indicator)",
            category="Cloud Hosting",
            source="http_headers" if "x-goog-" in " ".join(lower_headers.keys()) else "html_assets",
            confidence="MEDIUM",
            confidence_score=65,
            indicator_only=True,
            note="Cloud hosting indicator from Google Cloud headers or asset URLs.",
            detected_at=now_iso,
        )
    if "x-azure-ref" in lower_headers or "azurewebsites.net" in lower_html:
        _add_tech(
            registry,
            name="Microsoft Azure (Indicator)",
            category="Cloud Hosting",
            source="http_headers" if "x-azure-ref" in lower_headers else "html_assets",
            confidence="MEDIUM",
            confidence_score=65,
            indicator_only=True,
            note="Cloud hosting indicator from Azure headers or asset URLs.",
            detected_at=now_iso,
        )

    # 5. Analytics Tools
    if "googletagmanager.com/gtag" in lower_html or "google-analytics.com" in lower_html or "gtag(" in lower_html:
        _add_tech(
            registry,
            name="Google Analytics",
            category="Analytics",
            source="script_src",
            confidence="HIGH",
            confidence_score=95,
            detected_at=now_iso,
        )
    if "googletagmanager.com/gtm.js" in lower_html:
        _add_tech(
            registry,
            name="Google Tag Manager",
            category="Analytics",
            source="script_src",
            confidence="HIGH",
            confidence_score=95,
            detected_at=now_iso,
        )
    if "js.hs-scripts.com" in lower_html or "hubspot" in lower_html:
        _add_tech(
            registry,
            name="HubSpot",
            category="Analytics",
            source="script_src",
            confidence="HIGH",
            confidence_score=90,
            detected_at=now_iso,
        )
    if "cdn.mxpnl.com" in lower_html or "mixpanel" in lower_html:
        _add_tech(
            registry,
            name="Mixpanel",
            category="Analytics",
            source="script_src",
            confidence="HIGH",
            confidence_score=90,
            detected_at=now_iso,
        )
    if "static.hotjar.com" in lower_html:
        _add_tech(
            registry,
            name="Hotjar",
            category="Analytics",
            source="script_src",
            confidence="HIGH",
            confidence_score=90,
            detected_at=now_iso,
        )
    if "plausible.io/js" in lower_html:
        _add_tech(
            registry,
            name="Plausible Analytics",
            category="Analytics",
            source="script_src",
            confidence="HIGH",
            confidence_score=92,
            detected_at=now_iso,
        )

    # 6. CDN Technologies
    if "cf-ray" in lower_headers or "cloudflare" in server_header or "cdnjs.cloudflare.com" in lower_html:
        _add_tech(
            registry,
            name="Cloudflare",
            category="CDN",
            source="http_headers" if ("cf-ray" in lower_headers or "cloudflare" in server_header) else "html_assets",
            confidence="HIGH",
            confidence_score=95,
            detected_at=now_iso,
        )
    if "x-amz-cf-pop" in lower_headers or "cloudfront.net" in lower_html:
        _add_tech(
            registry,
            name="Amazon CloudFront",
            category="CDN",
            source="http_headers" if "x-amz-cf-pop" in lower_headers else "html_assets",
            confidence="HIGH",
            confidence_score=90,
            detected_at=now_iso,
        )
    if "fastly" in lower_headers.get("x-served-by", "") or "fastly" in lower_headers.get("via", ""):
        _add_tech(
            registry,
            name="Fastly",
            category="CDN",
            source="http_headers",
            confidence="HIGH",
            confidence_score=90,
            detected_at=now_iso,
        )
    if "akamai" in server_header or "akamaihd.net" in lower_html:
        _add_tech(
            registry,
            name="Akamai",
            category="CDN",
            source="http_headers" if "akamai" in server_header else "html_assets",
            confidence="MEDIUM",
            confidence_score=80,
            detected_at=now_iso,
        )

    return list(registry.values())


async def fetch_builtwith_technologies(
    domain: str,
    api_key: str | None = None,
) -> list[DetectedTechnology]:
    """Query authorized BuiltWith API when BUILTWITH_API_KEY is configured."""
    key = api_key or settings.builtwith_api_key
    if not key:
        return []

    now_iso = datetime.now(timezone.utc).isoformat()
    url = "https://api.builtwith.com/v21/api.json"
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            res = await client.get(url, params={"KEY": key, "LOOKUP": domain})
            if res.status_code != 200:
                return []
            payload = res.json()
    except Exception:
        return []

    results: list[DetectedTechnology] = []
    seen: set[str] = set()
    for result_entry in payload.get("Results", []):
        for path_entry in result_entry.get("Result", {}).get("Paths", []):
            for tech in path_entry.get("Technologies", []):
                name = tech.get("Name")
                if not name or name in seen:
                    continue
                seen.add(name)
                results.append(
                    DetectedTechnology(
                        name=str(name),
                        category=str(tech.get("Tag") or "BuiltWith"),
                        source="builtwith_api",
                        confidence="HIGH",
                        confidence_score=95,
                        indicator_only=False,
                        detected_at=now_iso,
                    )
                )
    return results


async def detect_website_technologies(
    *,
    html: str,
    headers: dict[str, str] | None = None,
    url: str = "",
    builtwith_api_key: str | None = None,
) -> list[DetectedTechnology]:
    local = detect_technologies_from_signals(html=html, headers=headers, url=url)
    domain = urlparse(url).hostname or ""
    if domain and (builtwith_api_key or settings.builtwith_api_key):
        bw = await fetch_builtwith_technologies(domain, api_key=builtwith_api_key)
        existing = {(t.name, t.source) for t in local}
        for item in bw:
            if (item.name, item.source) not in existing:
                local.append(item)
    return local


def generate_tech_opportunities(
    technologies: list[DetectedTechnology],
) -> list[TechOpportunity]:
    """Identify modernization and integration opportunities from detected technologies."""
    names = {t.name.lower() for t in technologies}
    categories = {t.category for t in technologies}
    opportunities: list[TechOpportunity] = []

    if "wordpress" in names or "php (indicator)" in names:
        opportunities.append(
            TechOpportunity(
                category="Modernization",
                title="Headless / Next.js frontend modernization",
                impact="HIGH",
                recommendation=(
                    "WordPress/PHP stack detected; consider decoupling with a modern React/Next.js "
                    "frontend for faster Core Web Vitals and reduced plugin maintenance."
                ),
            )
        )

    if "react" in names and "next.js" not in names:
        opportunities.append(
            TechOpportunity(
                category="Modernization",
                title="Upgrade React SPA to SSR/SSG with Next.js",
                impact="MEDIUM",
                recommendation=(
                    "Client-side React detected without Next.js; migrating to SSR/SSG improves "
                    "search engine indexing and initial page load speed."
                ),
            )
        )

    if "shopify" in names or "woocommerce" in names:
        opportunities.append(
            TechOpportunity(
                category="Integration",
                title="CRM, ERP & automated lifecycle integration",
                impact="HIGH",
                recommendation=(
                    "E-commerce platform detected; integrate order events with CRM/email automation "
                    "and custom checkout analytics."
                ),
            )
        )

    if "Analytics" not in categories:
        opportunities.append(
            TechOpportunity(
                category="Integration",
                title="Implement web analytics & conversion tracking",
                impact="MEDIUM",
                recommendation=(
                    "No analytics tool detected; integrate GA4, Plausible, or HubSpot tracking "
                    "to measure funnel conversion and lead attribution."
                ),
            )
        )

    if "CDN" not in categories:
        opportunities.append(
            TechOpportunity(
                category="Modernization",
                title="Add global CDN and edge caching",
                impact="MEDIUM",
                recommendation=(
                    "No CDN detected in public headers/assets; deploy Cloudflare or CloudFront "
                    "for global latency reduction and DDoS/WAF protection."
                ),
            )
        )

    return opportunities
