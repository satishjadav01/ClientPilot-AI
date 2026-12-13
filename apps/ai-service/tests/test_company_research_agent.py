import asyncio

from fastapi.testclient import TestClient

from app.main import app
from app.services.company_research_agent import (
    USER_SKILLS,
    CompanyResearchRequest,
    match_requirements_to_skills,
    run_company_research_agent,
)


def test_matches_requirements_against_user_skills():
    alignments, score = match_requirements_to_skills(
        [
            "Website Redesign & UX Modernization",
            "API & Third-Party System Integration",
            "Database-Driven Web Application",
        ]
    )
    assert len(alignments) == 3
    assert score >= 70
    for item in alignments:
        assert len(item.matched_skills) > 0
        assert set(item.matched_skills).issubset(set(USER_SKILLS))


def test_company_research_agent_analyzes_signals_and_identifies_uncertainty():
    res = asyncio.run(
        run_company_research_agent(
            CompanyResearchRequest(
                company_name="Acme Studio",
                domain="acmestudio.io",
                website_url="https://acmestudio.io",
                industry="Digital Agency",
                country="United States",
                description="B2B digital product agency",
                technologies=[{"name": "WordPress", "confidence": "HIGH"}],
                website_audits=[{"mobileFriendly": False, "sslValid": True}],
                detected_requirements=[
                    {
                        "title": "Website Redesign & UX Modernization",
                        "sourceUrl": "https://acmestudio.io",
                    }
                ],
                public_snippets=[
                    {
                        "title": "Careers at Acme",
                        "snippet": "Hiring React and Node.js developer for new client portal project.",
                        "source_url": "https://acmestudio.io/careers",
                    }
                ],
            )
        )
    )

    assert "Acme Studio" in res.company_summary
    assert len(res.hiring_signals) == 1
    assert len(res.advertised_projects) == 1
    assert len(res.skill_alignment) == 1
    assert "Next.js" in res.skill_alignment[0].matched_skills
    assert "https://acmestudio.io/careers" in res.evidence_urls
    assert res.research_confidence >= 70


def test_fastapi_company_research_endpoint():
    client = TestClient(app)
    res = client.post(
        "/api/v1/agents/company-research",
        json={
            "company_name": "Globex",
            "domain": "globex.io",
            "website_url": "https://globex.io",
            "industry": "E-commerce",
            "country": "United Kingdom",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["industry"] == "E-commerce"
    assert len(body["uncertainty_notes"]) > 0
