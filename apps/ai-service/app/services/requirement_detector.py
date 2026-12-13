from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field


class PublicSnippetInput(BaseModel):
    title: str = ""
    snippet: str = ""
    source_url: str


class RequirementDetectionRequest(BaseModel):
    company_name: str
    website_url: str
    description: str | None = None
    audit_status: str | None = None
    http_status: int | None = None
    ssl_valid: bool | None = None
    mobile_friendly: bool | None = None
    load_time_ms: int | None = None
    seo_score: int | None = None
    audit_findings: dict[str, Any] = Field(default_factory=dict)
    audit_issues: list[dict[str, Any]] = Field(default_factory=list)
    detected_technologies: list[dict[str, Any]] = Field(default_factory=list)
    public_snippets: list[PublicSnippetInput] = Field(default_factory=list)


class DetectedRequirementItem(BaseModel):
    category: str
    title: str
    observed_facts: list[str]
    evidence_summary: str
    source_url: str
    potential_service: str
    confidence_score: int
    hypothesis_reason: str
    detected_by_model: str = "evidence-requirement-engine-v1"
    detected_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class RequirementDetectionResponse(BaseModel):
    company_name: str
    website_url: str
    requirements: list[DetectedRequirementItem] = Field(default_factory=list)
    disclaimer: str = (
        "Observed facts are separated from AI-generated hypotheses. Detected requirements "
        "reflect potential opportunities inferred from public signals and do not confirm "
        "that the company intends to purchase development services."
    )


def _find_matching_snippets(
    snippets: list[PublicSnippetInput],
    keywords: tuple[str, ...],
) -> list[PublicSnippetInput]:
    matches: list[PublicSnippetInput] = []
    for s in snippets:
        combined = f"{s.title} {s.snippet}".lower()
        if any(kw in combined for kw in keywords) and s.source_url.strip():
            matches.append(s)
    return matches


def detect_development_requirements(
    payload: RequirementDetectionRequest,
) -> RequirementDetectionResponse:
    """
    Analyze company website audit findings, detected technologies, and publicly
    advertised business needs to identify potential development requirements.
    Strictly separates observed facts from AI-generated hypotheses and never
    emits a requirement without supporting evidence and a source URL.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    results: list[DetectedRequirementItem] = []

    findings = payload.audit_findings or {}
    availability = findings.get("availability", {}) if isinstance(findings, dict) else {}
    mobile_resp = findings.get("mobileResponsiveness", {}) if isinstance(findings, dict) else {}
    loading = findings.get("loadingBehavior", {}) if isinstance(findings, dict) else {}
    ecommerce = findings.get("ecommerce", {}) if isinstance(findings, dict) else {}
    forms = findings.get("forms", {}) if isinstance(findings, dict) else {}
    page_struct = findings.get("pageStructure", {}) if isinstance(findings, dict) else {}
    visible_content = findings.get("visibleContent", {}) if isinstance(findings, dict) else {}

    tech_names = {
        str(t.get("name", "")).lower()
        for t in payload.detected_technologies
        if isinstance(t, dict)
    }
    tech_categories = {
        str(t.get("category", "")).lower()
        for t in payload.detected_technologies
        if isinstance(t, dict)
    }

    snippets = list(payload.public_snippets)
    if payload.description and payload.website_url:
        snippets.append(
            PublicSnippetInput(
                title="Company description",
                snippet=payload.description,
                source_url=payload.website_url,
            )
        )

    def add_req(
        *,
        category: str,
        title: str,
        observed_facts: list[str],
        source_url: str,
        potential_service: str,
        confidence_score: int,
        hypothesis_reason: str,
    ) -> None:
        clean_facts = [f.strip() for f in observed_facts if f and f.strip()]
        if not clean_facts or not source_url.strip():
            return
        results.append(
            DetectedRequirementItem(
                category=category,
                title=title,
                observed_facts=clean_facts,
                evidence_summary="; ".join(clean_facts),
                source_url=source_url.strip(),
                potential_service=potential_service,
                confidence_score=max(10, min(95, confidence_score)),
                hypothesis_reason=hypothesis_reason,
                detected_at=now_iso,
            )
        )

    # 1. New website
    new_site_snippets = _find_matching_snippets(
        snippets, ("no website", "need a website", "new website", "build website", "launch website")
    )
    unreachable = (
        payload.audit_status == "FAILED"
        or availability.get("reachable") is False
        or (payload.http_status is not None and payload.http_status >= 500)
    )
    if unreachable or new_site_snippets:
        facts: list[str] = []
        src = payload.website_url
        if unreachable:
            facts.append(
                f"Website audit recorded status={payload.audit_status or 'FAILED'} "
                f"(HTTP {payload.http_status}) at {payload.website_url}."
            )
        if new_site_snippets:
            facts.append(f"Public listing states: '{new_site_snippets[0].snippet[:180]}'.")
            src = new_site_snippets[0].source_url
        add_req(
            category="NEW_WEBSITE",
            title="New Website Development",
            observed_facts=facts,
            source_url=src,
            potential_service="Custom Website Design & Development",
            confidence_score=80 if new_site_snippets else 65,
            hypothesis_reason=(
                "AI Hypothesis: Because the target domain is unreachable or public listings "
                "reference launching a web presence, the business may benefit from a new website. "
                "This does not confirm active purchasing intent."
            ),
        )

    # 2. Website redesign
    redesign_snippets = _find_matching_snippets(
        snippets, ("redesign", "outdated website", "modernize website", "revamp")
    )
    legacy_signals: list[str] = []
    if payload.mobile_friendly is False and page_struct.get("semanticLandmarks", 3) < 2:
        legacy_signals.append("Audit observed missing mobile optimization and minimal semantic page structure.")
    if visible_content.get("hasThinContent") and payload.seo_score is not None and payload.seo_score < 60:
        legacy_signals.append(f"Audit observed thin landing-page content with SEO score {payload.seo_score}/100.")
    if "wordpress" in tech_names and payload.load_time_ms and payload.load_time_ms > 3500:
        legacy_signals.append(f"WordPress site measured {payload.load_time_ms}ms load time.")

    if redesign_snippets or legacy_signals:
        facts = list(legacy_signals)
        src = payload.website_url
        if redesign_snippets:
            facts.append(f"Public reference mentions redesign/modernization: '{redesign_snippets[0].snippet[:180]}'.")
            src = redesign_snippets[0].source_url
        add_req(
            category="WEBSITE_REDESIGN",
            title="Website Redesign & UX Modernization",
            observed_facts=facts,
            source_url=src,
            potential_service="Website Redesign & Frontend Modernization (Next.js / React)",
            confidence_score=82 if redesign_snippets else 68,
            hypothesis_reason=(
                "AI Hypothesis: Observed layout, SEO, or modernization signals suggest a redesign "
                "could improve user engagement and search visibility, though no purchase intent is confirmed."
            ),
        )

    # 3. E-commerce development
    ecom_snippets = _find_matching_snippets(
        snippets, ("ecommerce", "e-commerce", "online store", "shopify", "woocommerce", "checkout")
    )
    if ecommerce.get("hasEcommerce") or "shopify" in tech_names or "woocommerce" in tech_names or ecom_snippets:
        facts = []
        src = payload.website_url
        if ecommerce.get("hasEcommerce"):
            facts.append(f"Website audit detected e-commerce signals: {ecommerce.get('signals', [])}.")
        if "shopify" in tech_names or "woocommerce" in tech_names:
            facts.append("Technology scan detected Shopify/WooCommerce storefront.")
        if ecom_snippets:
            facts.append(f"Public snippet references e-commerce: '{ecom_snippets[0].snippet[:180]}'.")
            src = ecom_snippets[0].source_url
        add_req(
            category="ECOMMERCE_DEVELOPMENT",
            title="E-commerce Storefront & Conversion Enhancement",
            observed_facts=facts,
            source_url=src,
            potential_service="E-commerce Development & Checkout Optimization",
            confidence_score=78 if (ecommerce.get("hasEcommerce") or ecom_snippets) else 65,
            hypothesis_reason=(
                "AI Hypothesis: Active or advertised e-commerce operations indicate potential value "
                "from storefront optimization, custom integrations, or checkout UX improvements."
            ),
        )

    # 4. CRM development
    crm_snippets = _find_matching_snippets(
        snippets, ("crm", "customer relationship", "lead management", "sales pipeline", "hubspot", "salesforce")
    )
    if crm_snippets:
        add_req(
            category="CRM_DEVELOPMENT",
            title="Custom CRM & Pipeline Management",
            observed_facts=[f"Public source mentions CRM/pipeline needs: '{crm_snippets[0].snippet[:180]}'."],
            source_url=crm_snippets[0].source_url,
            potential_service="Custom CRM Development & Sales Workflow Integration",
            confidence_score=76,
            hypothesis_reason=(
                "AI Hypothesis: Public references to CRM or pipeline workflows suggest the business "
                "may benefit from tailored CRM tooling or integration."
            ),
        )

    # 5. ERP development
    erp_snippets = _find_matching_snippets(
        snippets, ("erp", "enterprise resource", "inventory management", "supply chain", "warehouse")
    )
    if erp_snippets:
        add_req(
            category="ERP_DEVELOPMENT",
            title="ERP & Operations Management System",
            observed_facts=[f"Public source mentions ERP/inventory operations: '{erp_snippets[0].snippet[:180]}'."],
            source_url=erp_snippets[0].source_url,
            potential_service="Custom ERP & Inventory Software Development",
            confidence_score=75,
            hypothesis_reason=(
                "AI Hypothesis: References to inventory, supply chain, or ERP processes suggest "
                "potential need for integrated operations software."
            ),
        )

    # 6. SaaS development
    saas_snippets = _find_matching_snippets(
        snippets, ("saas", "multi-tenant", "subscription platform", "software platform", "web application")
    )
    if saas_snippets:
        add_req(
            category="SAAS_DEVELOPMENT",
            title="SaaS Platform Engineering",
            observed_facts=[f"Public source describes SaaS/platform initiative: '{saas_snippets[0].snippet[:180]}'."],
            source_url=saas_snippets[0].source_url,
            potential_service="Full-Stack SaaS Application Development",
            confidence_score=77,
            hypothesis_reason=(
                "AI Hypothesis: Publicly described software/subscription offerings indicate potential "
                "alignment with full-stack SaaS engineering support."
            ),
        )

    # 7. Admin dashboard
    admin_snippets = _find_matching_snippets(
        snippets, ("admin dashboard", "admin panel", "reporting dashboard", "internal portal", "analytics portal")
    )
    if admin_snippets:
        add_req(
            category="ADMIN_DASHBOARD",
            title="Internal Admin & Analytics Dashboard",
            observed_facts=[f"Public source references dashboard/portal needs: '{admin_snippets[0].snippet[:180]}'."],
            source_url=admin_snippets[0].source_url,
            potential_service="Admin Dashboard & Reporting Portal Development",
            confidence_score=74,
            hypothesis_reason=(
                "AI Hypothesis: Mentioned reporting or internal portal workflows suggest a custom "
                "admin dashboard could centralize operational visibility."
            ),
        )

    # 8. API integration
    api_snippets = _find_matching_snippets(
        snippets, ("api integration", "webhook", "rest api", "graphql", "third-party integration", "sync")
    )
    missing_analytics_integration = bool(payload.detected_technologies) and "analytics" not in tech_categories
    if api_snippets or missing_analytics_integration:
        facts = []
        src = payload.website_url
        if api_snippets:
            facts.append(f"Public source mentions API/integration needs: '{api_snippets[0].snippet[:180]}'.")
            src = api_snippets[0].source_url
        if missing_analytics_integration:
            facts.append("Technology scan found no analytics/attribution integration on the public site.")
        add_req(
            category="API_INTEGRATION",
            title="API & Third-Party System Integration",
            observed_facts=facts,
            source_url=src,
            potential_service="API Integration, Webhooks & Analytics Instrumentation",
            confidence_score=78 if api_snippets else 58,
            hypothesis_reason=(
                "AI Hypothesis: Observed integration references or missing analytics instrumentation "
                "suggest potential benefit from API and data-pipeline integrations."
            ),
        )

    # 9. Mobile-responsive improvements
    mobile_failed = (
        payload.mobile_friendly is False
        or mobile_resp.get("mobileFriendly") is False
        or mobile_resp.get("mobileHorizontalOverflow") is True
        or mobile_resp.get("hasViewportMeta") is False
    )
    if mobile_failed and payload.audit_status != "FAILED":
        facts = []
        if mobile_resp.get("hasViewportMeta") is False:
            facts.append("HTML lacks a responsive viewport meta tag.")
        if mobile_resp.get("mobileHorizontalOverflow") is True:
            facts.append("Playwright mobile viewport check (390px) detected horizontal overflow.")
        if not facts:
            facts.append("Website audit flagged mobile_friendly=false.")
        add_req(
            category="MOBILE_RESPONSIVE_IMPROVEMENTS",
            title="Mobile-Responsive Layout Improvements",
            observed_facts=facts,
            source_url=payload.website_url,
            potential_service="Responsive UI & Mobile UX Remediation",
            confidence_score=86,
            hypothesis_reason=(
                "AI Hypothesis: Measured mobile viewport overflow or missing viewport configuration "
                "can degrade mobile usability and search rankings."
            ),
        )

    # 10. Website performance improvements
    slow_load = (payload.load_time_ms is not None and payload.load_time_ms > 3000) or loading.get("slowLoad") is True
    missing_cdn = bool(payload.detected_technologies) and "cdn" not in tech_categories
    if slow_load or missing_cdn:
        facts = []
        if slow_load:
            facts.append(f"Observed page load time of {payload.load_time_ms or loading.get('loadTimeMs')}ms (>3000ms).")
        if missing_cdn:
            facts.append("No CDN detected in public HTTP headers or asset URLs.")
        add_req(
            category="WEBSITE_PERFORMANCE_IMPROVEMENTS",
            title="Website Performance & Core Web Vitals Optimization",
            observed_facts=facts,
            source_url=payload.website_url,
            potential_service="Performance Optimization & CDN Edge Caching",
            confidence_score=82 if slow_load else 55,
            hypothesis_reason=(
                "AI Hypothesis: Elevated load times or lack of edge CDN caching suggest performance "
                "engineering could improve conversion and SEO."
            ),
        )

    # 11. Database-driven applications
    db_snippets = _find_matching_snippets(
        snippets, ("booking system", "directory", "catalog", "database", "inventory", "member portal")
    )
    if db_snippets:
        add_req(
            category="DATABASE_DRIVEN_APPLICATIONS",
            title="Database-Driven Web Application",
            observed_facts=[f"Public source references structured data/portal workflows: '{db_snippets[0].snippet[:180]}'."],
            source_url=db_snippets[0].source_url,
            potential_service="Database-Driven Web Application & Backend Engineering",
            confidence_score=74,
            hypothesis_reason=(
                "AI Hypothesis: Advertised booking, directory, or portal capabilities suggest "
                "potential need for a scalable database-backed web application."
            ),
        )

    # 12. Automation systems
    auto_snippets = _find_matching_snippets(
        snippets, ("automation", "automate", "workflow", "manual process", "lead capture")
    )
    no_contact_form = forms and forms.get("hasContactForm") is False
    if auto_snippets or no_contact_form:
        facts = []
        src = payload.website_url
        if auto_snippets:
            facts.append(f"Public source mentions workflow/automation: '{auto_snippets[0].snippet[:180]}'.")
            src = auto_snippets[0].source_url
        if no_contact_form:
            facts.append("Website audit observed no interactive contact/lead-capture form on the landing page.")
        add_req(
            category="AUTOMATION_SYSTEMS",
            title="Lead Capture & Workflow Automation",
            observed_facts=facts,
            source_url=src,
            potential_service="Workflow Automation & Lead-Routing Systems",
            confidence_score=75 if auto_snippets else 56,
            hypothesis_reason=(
                "AI Hypothesis: Observed workflow references or missing automated lead-capture forms "
                "suggest automation could reduce manual overhead."
            ),
        )

    return RequirementDetectionResponse(
        company_name=payload.company_name,
        website_url=payload.website_url,
        requirements=results,
    )
