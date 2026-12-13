import asyncio

from fastapi.testclient import TestClient

from app.main import app
from app.services.client_recommendation_engine import (
    OFFERED_SERVICES,
    RecommendationRequest,
    generate_client_recommendations,
)


def test_returns_empty_recommendations_when_no_evidence_exists():
    res = asyncio.run(
        generate_client_recommendations(
            RecommendationRequest(
                company_name="Empty Corp",
                domain="empty.example.com",
                website_url="https://empty.example.com",
                industry="Technology",
                country="United States",
            )
        )
    )
    assert res.recommendations == []
    assert "no company requirements, budgets, or project deadlines" in res.disclaimer.lower()


def test_generates_all_8_fields_for_qualified_company_with_evidence():
    res = asyncio.run(
        generate_client_recommendations(
            RecommendationRequest(
                company_name="Acme Studio",
                domain="acmestudio.io",
                website_url="https://acmestudio.io",
                industry="Digital Agency",
                country="United States",
                lead_score=85,
                verified_contact_available=True,
                detected_requirements=[
                    {
                        "category": "CRM_DEVELOPMENT",
                        "title": "Custom CRM & Pipeline Management",
                        "observedFacts": ["Careers page mentions building internal CRM pipeline tools."],
                        "sourceUrl": "https://acmestudio.io/careers",
                    }
                ],
            )
        )
    )

    assert len(res.recommendations) == 1
    rec = res.recommendations[0]
    assert rec.recommended_service in OFFERED_SERVICES
    assert rec.estimated_complexity in ("LOW", "MEDIUM", "HIGH")
    assert len(rec.relevant_skills) > 0
    assert len(rec.supporting_evidence) == 1
    assert rec.evidence_urls == ["https://acmestudio.io/careers"]
    assert rec.why_potential_client
    assert rec.potential_problem
    assert rec.proposed_technical_solution
    assert rec.suggested_first_contact_approach


def test_fastapi_recommendations_endpoint():
    client = TestClient(app)
    res = client.post(
        "/api/v1/agents/recommendations/generate",
        json={
            "company_name": "ShopCo",
            "domain": "shopco.io",
            "website_url": "https://shopco.io",
            "industry": "E-commerce",
            "country": "United Kingdom",
            "detected_requirements": [
                {
                    "category": "ECOMMERCE_DEVELOPMENT",
                    "title": "E-commerce Storefront",
                    "observedFacts": ["Shopify storefront detected without custom checkout analytics."],
                    "sourceUrl": "https://shopco.io",
                }
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["recommendations"]) == 1
    assert body["recommendations"][0]["recommended_service"] == "E-commerce applications"
