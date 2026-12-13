import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.safe_browsing import (
    UnsafeUrlError,
    is_download_or_binary_url,
    validate_public_url,
)
from app.services.website_analyzer import evaluate_dom_snapshot


def test_safe_browsing_blocks_localhost_private_ips_and_metadata():
    blocked_urls = [
        "http://localhost:3000",
        "http://127.0.0.1:8000",
        "http://10.0.0.1/admin",
        "http://172.16.0.10",
        "http://192.168.1.1",
        "http://169.254.169.254/latest/meta-data/",
        "http://metadata.google.internal/computeMetadata/v1/",
        "file:///etc/passwd",
        "ftp://example.com/file",
        "http://[::1]:8080",
        "https://service.internal/api",
    ]
    for url in blocked_urls:
        with pytest.raises(UnsafeUrlError):
            validate_public_url(url)


def test_safe_browsing_blocks_dns_rebinding_to_private_ip():
    with pytest.raises(UnsafeUrlError):
        validate_public_url(
            "https://public-looking.example.com",
            dns_resolver=lambda _: ["10.20.30.40"],
        )


def test_safe_browsing_allows_public_http_https_and_blocks_dangerous_downloads():
    res = validate_public_url(
        "https://acme.example.com/about",
        dns_resolver=lambda _: ["93.184.216.34"],
    )
    assert res.scheme == "https"
    assert res.hostname == "acme.example.com"
    assert is_download_or_binary_url("https://acme.example.com/installer.exe") is True
    assert is_download_or_binary_url("https://acme.example.com/about") is False


def test_evaluate_dom_snapshot_covers_all_11_dimensions_and_opportunities():
    html = """
    <html lang="en">
      <head>
        <title>Acme Shop</title>
        <script src="https://cdn.shopify.com/s/files/theme.js"></script>
      </head>
      <body>
        <header><nav><a href="/shop">Shop</a></nav></header>
        <main>
          <p>Welcome to Acme Shop. Add to cart and checkout today. Email hello@acme.io</p>
          <img src="/hero.jpg" />
        </main>
        <footer><a href="/contact">Contact</a></footer>
      </body>
    </html>
    """
    result = evaluate_dom_snapshot(
        final_url="http://acme.example.com",
        http_status=200,
        load_time_ms=4200,
        redirect_count=1,
        html=html,
        dom_metrics={
            "title": "Acme Shop",
            "lang": "en",
            "hasViewportMeta": False,
            "mobileHorizontalOverflow": True,
            "navCount": 1,
            "navLinkCount": 1,
            "hasHeader": True,
            "hasMain": True,
            "hasFooter": True,
            "h1Count": 0,
            "formCount": 0,
            "imagesTotal": 1,
            "imagesMissingAlt": 1,
            "inputsWithoutLabel": 0,
            "buttonsWithoutLabel": 0,
            "visibleText": "Welcome to Acme Shop. Add to cart and checkout today. Email hello@acme.io",
            "wordCount": 14,
        },
        headers={"server": "cloudflare"},
    )

    assert result.status == "COMPLETED"
    assert result.ssl_valid is False
    assert result.mobile_friendly is False
    assert "Shopify" in result.tech_stack
    assert "Cloudflare" in result.tech_stack

    expected_keys = {
        "availability",
        "loadingBehavior",
        "mobileResponsiveness",
        "navigation",
        "pageStructure",
        "visibleContent",
        "contactInformation",
        "forms",
        "ecommerce",
        "seoBasics",
        "accessibilityBasics",
    }
    assert expected_keys.issubset(set(result.findings.keys()))
    assert result.findings["ecommerce"]["hasEcommerce"] is True
    assert "hello@acme.io" in result.findings["contactInformation"]["emailsFound"]
    assert len(result.issues) >= 4
    assert len(result.opportunities) >= 4


def test_fastapi_audit_endpoint_blocks_unsafe_url():
    client = TestClient(app)
    res = client.post("/api/v1/website/audit", json={"url": "http://169.254.169.254/latest/meta-data/"})
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "BLOCKED"
    assert body["error_message"]
