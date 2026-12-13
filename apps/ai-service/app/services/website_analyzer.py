from __future__ import annotations

import base64
import re
import time
from typing import Any, Callable

from pydantic import BaseModel, Field

from app.core.config import settings
from app.services.safe_browsing import (
    MAX_EXECUTION_TIME_MS,
    MAX_PAGE_SIZE_BYTES,
    MAX_REDIRECTS,
    MAX_SCREENSHOT_BYTES,
    UnsafeUrlError,
    is_download_or_binary_url,
    validate_public_url,
)
from app.services.tech_detector import (
    DetectedTechnology,
    detect_technologies_from_signals,
    fetch_builtwith_technologies,
    generate_tech_opportunities,
)


class DetectedIssue(BaseModel):
    severity: str  # HIGH | MEDIUM | LOW
    category: str
    title: str
    description: str


class DevelopmentOpportunity(BaseModel):
    category: str
    title: str
    impact: str  # HIGH | MEDIUM | LOW
    recommendation: str


class WebsiteAnalysisResult(BaseModel):
    url: str
    status: str = "COMPLETED"  # COMPLETED | FAILED | BLOCKED
    http_status: int | None = None
    ssl_valid: bool = False
    mobile_friendly: bool = False
    load_time_ms: int = 0
    tech_stack: list[str] = Field(default_factory=list)
    detected_technologies: list[DetectedTechnology] = Field(default_factory=list)
    seo_score: int = 0
    findings: dict[str, Any] = Field(default_factory=dict)
    issues: list[DetectedIssue] = Field(default_factory=list)
    opportunities: list[DevelopmentOpportunity] = Field(default_factory=list)
    screenshot_base64: str | None = None
    error_message: str | None = None


EMAIL_REGEX = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_REGEX = re.compile(r"(?:\+?\d[\d\s().-]{7,}\d)")


def detect_tech_stack(html: str, headers: dict[str, str] | None = None) -> list[str]:
    stack: list[str] = []
    lower = html.lower()
    if "_next/static" in lower or "__next_data__" in lower:
        stack.append("Next.js")
    if "wp-content" in lower or "wp-includes" in lower:
        stack.append("WordPress")
    if "cdn.shopify.com" in lower or "shopify.theme" in lower:
        stack.append("Shopify")
    if "woocommerce" in lower:
        stack.append("WooCommerce")
    if "wixstatic.com" in lower:
        stack.append("Wix")
    if "squarespace.com" in lower:
        stack.append("Squarespace")
    if "googletagmanager.com" in lower or "gtag(" in lower:
        stack.append("Google Analytics")
    if "js.hs-scripts.com" in lower or "hubspot" in lower:
        stack.append("HubSpot")
    if "react" in lower or "data-reactroot" in lower:
        stack.append("React")

    if headers:
        lower_headers = {k.lower(): v.lower() for k, v in headers.items()}
        server = lower_headers.get("server", "")
        if "cloudflare" in server:
            stack.append("Cloudflare")
        elif "nginx" in server:
            stack.append("Nginx")
    return list(dict.fromkeys(stack))


def evaluate_dom_snapshot(
    *,
    final_url: str,
    http_status: int | None,
    load_time_ms: int,
    redirect_count: int,
    html: str,
    dom_metrics: dict[str, Any],
    headers: dict[str, str] | None = None,
    screenshot_base64: str | None = None,
) -> WebsiteAnalysisResult:
    """
    Analyze extracted Playwright DOM metrics + HTML into structured findings,
    detected issues, and development opportunities across all 11 audit dimensions.
    """
    ssl_valid = final_url.lower().startswith("https://")
    reachable = http_status is not None and 200 <= http_status < 400
    lower_html = html[:MAX_PAGE_SIZE_BYTES].lower()
    detected_technologies = detect_technologies_from_signals(
        html=html[:MAX_PAGE_SIZE_BYTES],
        headers=headers,
        url=final_url,
    )
    tech_stack = [t.name for t in detected_technologies]

    # 1. Availability & 2. Page Loading
    availability = {
        "reachable": reachable,
        "httpStatus": http_status,
        "sslValid": ssl_valid,
        "finalUrl": final_url,
    }
    loading_behavior = {
        "loadTimeMs": load_time_ms,
        "domContentLoadedMs": dom_metrics.get("domContentLoadedMs"),
        "redirectCount": redirect_count,
        "resourceErrorCount": dom_metrics.get("resourceErrorCount", 0),
        "slowLoad": load_time_ms > 3500,
    }

    # 3. Mobile Responsiveness
    has_viewport = bool(
        dom_metrics.get("hasViewportMeta")
        or ('name="viewport"' in lower_html or "name='viewport'" in lower_html)
    )
    mobile_overflow = bool(dom_metrics.get("mobileHorizontalOverflow", False))
    mobile_friendly = has_viewport and not mobile_overflow
    mobile_responsiveness = {
        "hasViewportMeta": has_viewport,
        "mobileHorizontalOverflow": mobile_overflow,
        "mobileFriendly": mobile_friendly,
    }

    # 4. Navigation
    nav_count = int(dom_metrics.get("navCount", 0))
    nav_link_count = int(dom_metrics.get("navLinkCount", 0))
    navigation = {
        "navCount": nav_count,
        "navLinkCount": nav_link_count,
        "hasHeaderNav": bool(dom_metrics.get("hasHeaderNav", nav_count > 0)),
        "hasFooterNav": bool(dom_metrics.get("hasFooterNav", False)),
    }

    # 5. Page Structure
    h1_count = int(dom_metrics.get("h1Count", 0))
    has_header = bool(dom_metrics.get("hasHeader", "<header" in lower_html))
    has_main = bool(dom_metrics.get("hasMain", "<main" in lower_html))
    has_footer = bool(dom_metrics.get("hasFooter", "<footer" in lower_html))
    page_structure = {
        "hasHeader": has_header,
        "hasMain": has_main,
        "hasFooter": has_footer,
        "h1Count": h1_count,
        "headingCount": int(dom_metrics.get("headingCount", h1_count)),
        "semanticLandmarks": sum([has_header, has_main, has_footer]),
    }

    # 6. Visible Content
    title = dom_metrics.get("title")
    if title is None:
        m = re.search(r"<title[^>]*>(.*?)</title>", html, re.IGNORECASE | re.DOTALL)
        title = m.group(1).strip() if m else None
    visible_text = str(dom_metrics.get("visibleText", ""))
    word_count = int(dom_metrics.get("wordCount", len(visible_text.split())))
    visible_content = {
        "title": title,
        "wordCount": word_count,
        "hasThinContent": word_count < 150,
        "language": dom_metrics.get("lang"),
    }

    # 7. Contact Information
    emails_found = list(dict.fromkeys(EMAIL_REGEX.findall(visible_text + " " + html[:100_000])))[:10]
    phones_found = list(dict.fromkeys(PHONE_REGEX.findall(visible_text)))[:10]
    has_contact_link = bool(
        dom_metrics.get("hasContactLink")
        or ("mailto:" in lower_html or "tel:" in lower_html or "/contact" in lower_html)
    )
    contact_info = {
        "emailsFound": emails_found,
        "phonesFound": phones_found,
        "hasContactLink": has_contact_link,
        "hasPublicContactInfo": bool(emails_found or phones_found or has_contact_link),
    }

    # 8. Forms
    form_count = int(dom_metrics.get("formCount", lower_html.count("<form")))
    has_contact_form = bool(dom_metrics.get("hasContactForm", form_count > 0))
    forms_info = {
        "formCount": form_count,
        "hasContactForm": has_contact_form,
        "hasSearchForm": bool(dom_metrics.get("hasSearchForm", False)),
    }

    # 9. E-commerce Functionality
    ecommerce_signals = [
        sig
        for sig in ("add to cart", "shopping cart", "checkout", "shopify", "woocommerce", "/cart")
        if sig in lower_html or sig in visible_text.lower()
    ]
    has_ecommerce = bool(dom_metrics.get("hasEcommerce") or len(ecommerce_signals) > 0)
    ecommerce_info = {
        "hasEcommerce": has_ecommerce,
        "signals": ecommerce_signals,
        "platform": (
            "Shopify"
            if "Shopify" in tech_stack
            else "WooCommerce"
            if "WooCommerce" in tech_stack
            else None
        ),
    }

    # 10. SEO Basics
    has_meta_desc = bool(
        dom_metrics.get("hasMetaDescription")
        or ('name="description"' in lower_html or "name='description'" in lower_html)
    )
    has_canonical = bool(dom_metrics.get("hasCanonical") or 'rel="canonical"' in lower_html)
    has_og = bool(dom_metrics.get("hasOpenGraph") or 'property="og:' in lower_html)
    seo_score = 0
    if reachable:
        seo_score += 25
    if ssl_valid:
        seo_score += 15
    if title:
        seo_score += 15
    if has_meta_desc:
        seo_score += 15
    if mobile_friendly:
        seo_score += 15
    if h1_count == 1:
        seo_score += 10
    if has_canonical or has_og:
        seo_score += 5

    seo_basics = {
        "title": title,
        "hasMetaDescription": has_meta_desc,
        "hasCanonical": has_canonical,
        "hasOpenGraph": has_og,
        "h1Count": h1_count,
        "seoScore": min(seo_score, 100),
    }

    # 11. Accessibility Basics
    images_total = int(dom_metrics.get("imagesTotal", 0))
    images_missing_alt = int(dom_metrics.get("imagesMissingAlt", 0))
    inputs_without_label = int(dom_metrics.get("inputsWithoutLabel", 0))
    buttons_without_label = int(dom_metrics.get("buttonsWithoutLabel", 0))
    has_lang_attr = bool(dom_metrics.get("lang"))
    a11y_score = 100
    if not has_lang_attr:
        a11y_score -= 15
    if images_missing_alt > 0:
        a11y_score -= min(30, images_missing_alt * 5)
    if inputs_without_label > 0:
        a11y_score -= min(25, inputs_without_label * 5)
    if buttons_without_label > 0:
        a11y_score -= min(20, buttons_without_label * 5)
    if h1_count == 0:
        a11y_score -= 10
    accessibility_basics = {
        "hasLangAttr": has_lang_attr,
        "imagesTotal": images_total,
        "imagesMissingAlt": images_missing_alt,
        "inputsWithoutLabel": inputs_without_label,
        "buttonsWithoutLabel": buttons_without_label,
        "accessibilityScore": max(0, a11y_score),
    }

    # Issues & Development Opportunities
    issues: list[DetectedIssue] = []
    opportunities: list[DevelopmentOpportunity] = []

    if not reachable:
        issues.append(
            DetectedIssue(
                severity="HIGH",
                category="availability",
                title="Website unreachable or returning error status",
                description=f"HTTP status {http_status} returned for {final_url}.",
            )
        )
    if not ssl_valid:
        issues.append(
            DetectedIssue(
                severity="HIGH",
                category="security",
                title="Missing HTTPS / SSL",
                description="Website is not served over HTTPS.",
            )
        )
        opportunities.append(
            DevelopmentOpportunity(
                category="Security & Trust",
                title="Enable HTTPS with TLS certificate",
                impact="HIGH",
                recommendation="Migrate site traffic to HTTPS with automatic SSL renewal.",
            )
        )
    if not mobile_friendly:
        issues.append(
            DetectedIssue(
                severity="HIGH",
                category="mobile",
                title="Poor mobile responsiveness",
                description="Missing viewport meta tag or horizontal overflow detected on mobile viewport.",
            )
        )
        opportunities.append(
            DevelopmentOpportunity(
                category="Responsive Redesign",
                title="Modernize mobile-first responsive layout",
                impact="HIGH",
                recommendation="Implement responsive breakpoints and viewport configuration.",
            )
        )
    if load_time_ms > 3500:
        issues.append(
            DetectedIssue(
                severity="MEDIUM",
                category="performance",
                title="Slow page load time",
                description=f"Page took {load_time_ms}ms to load (>3500ms threshold).",
            )
        )
        opportunities.append(
            DevelopmentOpportunity(
                category="Performance Optimization",
                title="Optimize asset delivery and page speed",
                impact="MEDIUM",
                recommendation="Compress images, defer non-critical scripts, and enable caching.",
            )
        )
    if not title or not has_meta_desc or h1_count == 0:
        issues.append(
            DetectedIssue(
                severity="MEDIUM",
                category="seo",
                title="Incomplete on-page SEO fundamentals",
                description="Missing title tag, meta description, or primary H1 heading.",
            )
        )
        opportunities.append(
            DevelopmentOpportunity(
                category="SEO & Growth",
                title="Implement technical SEO metadata and heading structure",
                impact="MEDIUM",
                recommendation="Add unique title, meta description, canonical URL, and single H1.",
            )
        )
    if not has_contact_form:
        opportunities.append(
            DevelopmentOpportunity(
                category="Lead Conversion",
                title="Add lead capture / contact form",
                impact="HIGH",
                recommendation="Embed an accessible contact or quote request form above the fold.",
            )
        )
    if not contact_info["hasPublicContactInfo"]:
        issues.append(
            DetectedIssue(
                severity="LOW",
                category="contact",
                title="No visible contact email or phone",
                description="Visitors cannot easily locate public contact details on the landing page.",
            )
        )
    if images_missing_alt > 0 or not has_lang_attr or inputs_without_label > 0:
        issues.append(
            DetectedIssue(
                severity="MEDIUM",
                category="accessibility",
                title="Accessibility gaps detected",
                description=(
                    f"{images_missing_alt} images missing alt text, "
                    f"{inputs_without_label} unlabeled inputs."
                ),
            )
        )
        opportunities.append(
            DevelopmentOpportunity(
                category="Accessibility",
                title="Remediate WCAG baseline issues",
                impact="MEDIUM",
                recommendation="Add descriptive alt attributes, form labels, and HTML lang attribute.",
            )
        )

    for tech_opp in generate_tech_opportunities(detected_technologies):
        opportunities.append(
            DevelopmentOpportunity(
                category=tech_opp.category,
                title=tech_opp.title,
                impact=tech_opp.impact,
                recommendation=tech_opp.recommendation,
            )
        )

    findings = {
        "availability": availability,
        "loadingBehavior": loading_behavior,
        "mobileResponsiveness": mobile_responsiveness,
        "navigation": navigation,
        "pageStructure": page_structure,
        "visibleContent": visible_content,
        "contactInformation": contact_info,
        "forms": forms_info,
        "ecommerce": ecommerce_info,
        "seoBasics": seo_basics,
        "accessibilityBasics": accessibility_basics,
        "lighthouse": {
            "measured": False,
            "note": "Lighthouse/PageSpeed API not configured; only actual Playwright navigation timings are reported.",
        },
    }

    return WebsiteAnalysisResult(
        url=final_url,
        status="COMPLETED",
        http_status=http_status,
        ssl_valid=ssl_valid,
        mobile_friendly=mobile_friendly,
        load_time_ms=load_time_ms,
        tech_stack=tech_stack,
        detected_technologies=detected_technologies,
        seo_score=min(seo_score, 100),
        findings=findings,
        issues=issues,
        opportunities=opportunities,
        screenshot_base64=screenshot_base64,
    )


async def analyze_website_with_playwright(
    raw_url: str,
    *,
    capture_screenshot: bool = True,
    dns_resolver: Callable[[str], list[str]] | None = None,
) -> WebsiteAnalysisResult:
    """
    Safely analyze a public HTTP/HTTPS website using headless Playwright Chromium.
    Enforces SSRF protection, redirect limits, size limits, execution timeout,
    and disables file downloads.
    """
    try:
        validated = validate_public_url(raw_url, dns_resolver=dns_resolver)
    except UnsafeUrlError as exc:
        return WebsiteAnalysisResult(
            url=raw_url,
            status="BLOCKED",
            error_message=str(exc),
            findings={"blocked": True, "reason": str(exc)},
        )

    start = time.monotonic()

    try:
        from playwright.async_api import async_playwright
    except ImportError as exc:
        return WebsiteAnalysisResult(
            url=validated.url,
            status="FAILED",
            error_message=f"Playwright is not installed: {exc}",
            findings={"reachable": False, "error": str(exc)},
        )

    redirect_count = 0
    resource_error_count = 0
    blocked_redirect_reason: str | None = None

    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(
                headless=True,
                args=[
                    "--no-sandbox",
                    "--disable-dev-shm-usage",
                    "--disable-gpu",
                    "--disable-extensions",
                ],
            )
            try:
                context = await browser.new_context(
                    accept_downloads=False,
                    viewport={"width": 1280, "height": 800},
                    user_agent="ClientPilotAI-WebsiteAnalyzer/1.0",
                    ignore_https_errors=False,
                )
                page = await context.new_page()
                page.set_default_timeout(MAX_EXECUTION_TIME_MS)
                page.set_default_navigation_timeout(MAX_EXECUTION_TIME_MS)

                async def handle_route(route: Any) -> None:
                    nonlocal blocked_redirect_reason
                    req = route.request
                    req_url = req.url
                    if is_download_or_binary_url(req_url):
                        await route.abort()
                        return
                    if req.resource_type in ("media", "font"):
                        await route.abort()
                        return
                    if req.is_navigation_request():
                        try:
                            validate_public_url(req_url, dns_resolver=dns_resolver)
                        except UnsafeUrlError as exc:
                            blocked_redirect_reason = str(exc)
                            await route.abort()
                            return
                    await route.continue_()

                await page.route("**/*", handle_route)

                def on_response(resp: Any) -> None:
                    nonlocal redirect_count
                    if 300 <= resp.status < 400 and resp.request.is_navigation_request():
                        redirect_count += 1
                    elif resp.status >= 400:
                        nonlocal resource_error_count
                        resource_error_count += 1

                page.on("response", on_response)

                response = await page.goto(
                    validated.url,
                    wait_until="domcontentloaded",
                    timeout=MAX_EXECUTION_TIME_MS,
                )

                if blocked_redirect_reason:
                    return WebsiteAnalysisResult(
                        url=validated.url,
                        status="BLOCKED",
                        error_message=blocked_redirect_reason,
                        findings={"blocked": True, "reason": blocked_redirect_reason},
                    )

                if redirect_count > MAX_REDIRECTS:
                    return WebsiteAnalysisResult(
                        url=page.url,
                        status="BLOCKED",
                        error_message=f"Exceeded maximum redirect limit ({MAX_REDIRECTS}).",
                        findings={"blocked": True, "redirectCount": redirect_count},
                    )

                load_time_ms = round((time.monotonic() - start) * 1000)
                http_status = response.status if response else None
                headers = dict(response.headers) if response else {}
                raw_html = await page.content()
                html = raw_html[:MAX_PAGE_SIZE_BYTES]

                dom_metrics: dict[str, Any] = await page.evaluate(
                    """() => {
                        const navEls = document.querySelectorAll('nav');
                        const navLinks = document.querySelectorAll('nav a');
                        const h1s = document.querySelectorAll('h1');
                        const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
                        const forms = document.querySelectorAll('form');
                        const imgs = Array.from(document.querySelectorAll('img'));
                        const inputs = Array.from(document.querySelectorAll('input, textarea, select'));
                        const buttons = Array.from(document.querySelectorAll('button'));
                        const viewport = document.querySelector('meta[name="viewport"]');
                        const metaDesc = document.querySelector('meta[name="description"]');
                        const canonical = document.querySelector('link[rel="canonical"]');
                        const og = document.querySelector('meta[property^="og:"]');
                        const bodyText = (document.body?.innerText || '').trim();
                        const perfNav = performance.getEntriesByType('navigation')[0];

                        return {
                            title: document.title || null,
                            lang: document.documentElement.getAttribute('lang') || null,
                            hasViewportMeta: Boolean(viewport),
                            hasMetaDescription: Boolean(metaDesc && metaDesc.getAttribute('content')),
                            hasCanonical: Boolean(canonical),
                            hasOpenGraph: Boolean(og),
                            navCount: navEls.length,
                            navLinkCount: navLinks.length,
                            hasHeaderNav: Boolean(document.querySelector('header nav')),
                            hasFooterNav: Boolean(document.querySelector('footer nav')),
                            hasHeader: Boolean(document.querySelector('header')),
                            hasMain: Boolean(document.querySelector('main')),
                            hasFooter: Boolean(document.querySelector('footer')),
                            h1Count: h1s.length,
                            headingCount: headings.length,
                            formCount: forms.length,
                            hasSearchForm: Boolean(document.querySelector('form input[type="search"], form[role="search"]')),
                            hasContactLink: Boolean(document.querySelector('a[href^="mailto:"], a[href^="tel:"], a[href*="contact"]')),
                            imagesTotal: imgs.length,
                            imagesMissingAlt: imgs.filter((i) => !i.hasAttribute('alt') || !i.getAttribute('alt').trim()).length,
                            inputsWithoutLabel: inputs.filter((el) => {
                                const type = (el.getAttribute('type') || '').toLowerCase();
                                if (type === 'hidden' || type === 'submit') return false;
                                const id = el.getAttribute('id');
                                const hasFor = id && document.querySelector(`label[for="${id}"]`);
                                const hasWrap = el.closest('label');
                                const hasAria = el.getAttribute('aria-label') || el.getAttribute('placeholder');
                                return !hasFor && !hasWrap && !hasAria;
                            }).length,
                            buttonsWithoutLabel: buttons.filter((b) => !(b.innerText || '').trim() && !b.getAttribute('aria-label')).length,
                            visibleText: bodyText.slice(0, 20000),
                            wordCount: bodyText ? bodyText.split(/\\s+/).length : 0,
                            domContentLoadedMs: perfNav ? Math.round(perfNav.domContentLoadedEventEnd) : null,
                        };
                    }"""
                )
                dom_metrics["resourceErrorCount"] = resource_error_count

                # Check mobile responsiveness at 390x844
                await page.set_viewport_size({"width": 390, "height": 844})
                mobile_overflow = await page.evaluate(
                    "() => document.documentElement.scrollWidth > window.innerWidth"
                )
                dom_metrics["mobileHorizontalOverflow"] = bool(mobile_overflow)

                screenshot_b64: str | None = None
                if capture_screenshot and http_status and http_status < 500:
                    await page.set_viewport_size({"width": 1280, "height": 800})
                    raw_shot = await page.screenshot(type="jpeg", quality=60, full_page=False)
                    if len(raw_shot) <= MAX_SCREENSHOT_BYTES:
                        screenshot_b64 = (
                            "data:image/jpeg;base64,"
                            + base64.b64encode(raw_shot).decode("ascii")
                        )

                result = evaluate_dom_snapshot(
                    final_url=page.url,
                    http_status=http_status,
                    load_time_ms=load_time_ms,
                    redirect_count=redirect_count,
                    html=html,
                    dom_metrics=dom_metrics,
                    headers=headers,
                    screenshot_base64=screenshot_b64,
                )
                bw_techs = await fetch_builtwith_technologies(validated.hostname)
                if bw_techs:
                    existing = {(t.name, t.source) for t in result.detected_technologies}
                    for item in bw_techs:
                        if (item.name, item.source) not in existing:
                            result.detected_technologies.append(item)
                            if item.name not in result.tech_stack:
                                result.tech_stack.append(item.name)

                if settings.pagespeed_api_key:
                    try:
                        import httpx
                        async with httpx.AsyncClient(timeout=12.0) as ps_client:
                            ps_res = await ps_client.get(
                                "https://www.googleapis.com/pagespeedonline/v5/runPagespeed",
                                params={
                                    "url": page.url,
                                    "key": settings.pagespeed_api_key,
                                    "category": ["performance", "accessibility", "seo", "best-practices"],
                                },
                            )
                            if ps_res.status_code == 200:
                                cats = ps_res.json().get("lighthouseResult", {}).get("categories", {})
                                result.findings["lighthouse"] = {
                                    "measured": True,
                                    "source": "pagespeed_insights",
                                    "performance": round((cats.get("performance", {}).get("score") or 0) * 100),
                                    "accessibility": round((cats.get("accessibility", {}).get("score") or 0) * 100),
                                    "seo": round((cats.get("seo", {}).get("score") or 0) * 100),
                                    "bestPractices": round((cats.get("best-practices", {}).get("score") or 0) * 100),
                                }
                    except Exception:
                        pass

                return result
            finally:
                await browser.close()
    except Exception as exc:
        load_time_ms = round((time.monotonic() - start) * 1000)
        return WebsiteAnalysisResult(
            url=validated.url,
            status="FAILED",
            load_time_ms=load_time_ms,
            error_message=str(exc),
            findings={"reachable": False, "error": str(exc)},
        )
