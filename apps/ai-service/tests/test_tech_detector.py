from app.services.tech_detector import (
    detect_technologies_from_signals,
    generate_tech_opportunities,
)


def test_detects_frameworks_cms_analytics_cdn_and_cloud_indicators():
    html = """
    <html>
      <head>
        <script src="/_next/static/chunks/main.js"></script>
        <script src="https://www.googletagmanager.com/gtag/js?id=G-12345"></script>
      </head>
      <body>
        <div id="__next" data-reactroot="">Hello</div>
      </body>
    </html>
    """
    headers = {
        "server": "cloudflare",
        "cf-ray": "12345-LAX",
        "x-vercel-id": "iad1::abc",
        "x-powered-by": "Next.js",
    }

    techs = detect_technologies_from_signals(html=html, headers=headers, url="https://example.com")
    names = {t.name for t in techs}

    assert "Next.js" in names
    assert "React" in names
    assert "Google Analytics" in names
    assert "Cloudflare" in names
    assert "Vercel (Cloud Hosting)" in names
    assert "Node.js (Indicator)" in names

    node_tech = next(t for t in techs if t.name == "Node.js (Indicator)")
    assert node_tech.indicator_only is True
    assert node_tech.source == "http_headers"


def test_never_claims_server_side_confirmed_from_html_alone():
    html = """
    <html>
      <body>
        <form action="/contact.php" method="post"></form>
        <script>console.log('express node');</script>
      </body>
    </html>
    """
    techs = detect_technologies_from_signals(html=html, headers={}, url="https://example.com")
    names = {t.name for t in techs}

    # Node.js should NOT be claimed from frontend HTML text alone
    assert "Node.js (Indicator)" not in names

    # PHP .php link is marked as low-confidence indicator only with disclaimer
    php_tech = next(t for t in techs if t.name == "PHP (Indicator)")
    assert php_tech.indicator_only is True
    assert php_tech.confidence == "LOW"
    assert "not confirmed from frontend HTML alone" in (php_tech.note or "")


def test_detects_vue_angular_wordpress_shopify_and_generates_opportunities():
    wp_html = '<link rel="stylesheet" href="/wp-content/themes/theme/style.css" />'
    wp_techs = detect_technologies_from_signals(html=wp_html, headers={}, url="https://wp.example.com")
    assert any(t.name == "WordPress" for t in wp_techs)

    opps = generate_tech_opportunities(wp_techs)
    opp_titles = {o.title for o in opps}
    assert "Headless / Next.js frontend modernization" in opp_titles
    assert "Implement web analytics & conversion tracking" in opp_titles
    assert "Add global CDN and edge caching" in opp_titles

    vue_angular_shopify = detect_technologies_from_signals(
        html='<div data-v-123 ng-version="17.0.0"></div><script src="https://cdn.shopify.com/s/files/x.js"></script>',
        headers={},
        url="https://shop.example.com",
    )
    vas_names = {t.name for t in vue_angular_shopify}
    assert {"Vue", "Angular", "Shopify"}.issubset(vas_names)
