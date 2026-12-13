from fastapi.testclient import TestClient

from app.main import app
from app.services.requirement_detector import (
    PublicSnippetInput,
    RequirementDetectionRequest,
    detect_development_requirements,
)


def test_returns_no_requirements_without_supporting_evidence():
    res = detect_development_requirements(
        RequirementDetectionRequest(
            company_name="Healthy Corp",
            website_url="https://healthy.example.com",
            audit_status="COMPLETED",
            http_status=200,
            ssl_valid=True,
            mobile_friendly=True,
            load_time_ms=450,
            seo_score=95,
            audit_findings={
                "availability": {"reachable": True},
                "mobileResponsiveness": {"mobileFriendly": True, "hasViewportMeta": True, "mobileHorizontalOverflow": False},
                "loadingBehavior": {"slowLoad": False},
                "forms": {"hasContactForm": True},
            },
            detected_technologies=[
                {"name": "Next.js", "category": "Frontend Framework"},
                {"name": "Google Analytics", "category": "Analytics"},
                {"name": "Cloudflare", "category": "CDN"},
            ],
            public_snippets=[],
        )
    )

    assert res.requirements == []
    assert "do not confirm" in res.disclaimer.lower()


def test_detects_all_requirement_categories_with_facts_separated_from_hypotheses():
    res = detect_development_requirements(
        RequirementDetectionRequest(
            company_name="Growth Co",
            website_url="https://growth.example.com",
            audit_status="COMPLETED",
            http_status=200,
            mobile_friendly=False,
            load_time_ms=4800,
            seo_score=40,
            audit_findings={
                "availability": {"reachable": False},
                "mobileResponsiveness": {"mobileFriendly": False, "hasViewportMeta": False, "mobileHorizontalOverflow": True},
                "loadingBehavior": {"slowLoad": True, "loadTimeMs": 4800},
                "ecommerce": {"hasEcommerce": True, "signals": ["add to cart"]},
                "forms": {"hasContactForm": False},
                "pageStructure": {"semanticLandmarks": 1},
                "visibleContent": {"hasThinContent": True},
            },
            detected_technologies=[{"name": "WordPress", "category": "CMS"}],
            public_snippets=[
                PublicSnippetInput(
                    title="Hiring & Ops",
                    snippet=(
                        "Looking to launch a new website, redesign outdated website, build CRM pipeline, ERP inventory "
                        "management, SaaS subscription platform, admin dashboard, API integration, "
                        "booking system database, and workflow automation."
                    ),
                    source_url="https://jobs.example.com/growth-co",
                )
            ],
        )
    )

    categories = {r.category for r in res.requirements}
    expected = {
        "NEW_WEBSITE",
        "WEBSITE_REDESIGN",
        "ECOMMERCE_DEVELOPMENT",
        "CRM_DEVELOPMENT",
        "ERP_DEVELOPMENT",
        "SAAS_DEVELOPMENT",
        "ADMIN_DASHBOARD",
        "API_INTEGRATION",
        "MOBILE_RESPONSIVE_IMPROVEMENTS",
        "WEBSITE_PERFORMANCE_IMPROVEMENTS",
        "DATABASE_DRIVEN_APPLICATIONS",
        "AUTOMATION_SYSTEMS",
    }
    assert expected.issubset(categories)

    for req in res.requirements:
        assert len(req.observed_facts) > 0
        assert req.source_url.startswith("https://")
        assert req.potential_service
        assert 10 <= req.confidence_score <= 95
        assert req.hypothesis_reason.startswith("AI Hypothesis:")


def test_fastapi_requirements_detect_endpoint():
    client = TestClient(app)
    res = client.post(
        "/api/v1/requirements/detect",
        json={
            "company_name": "Acme Shop",
            "website_url": "https://acmeshop.example.com",
            "mobile_friendly": False,
            "audit_findings": {
                "mobileResponsiveness": {"mobileFriendly": False, "hasViewportMeta": False}
            },
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["requirements"]) == 1
    assert body["requirements"][0]["category"] == "MOBILE_RESPONSIVE_IMPROVEMENTS"
