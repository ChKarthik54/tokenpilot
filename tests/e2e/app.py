import pathlib, sys
from playwright.sync_api import sync_playwright
URL = pathlib.Path("dist/index.html").resolve().as_uri()
SHOTS = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/shots"); SHOTS.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch()
    for width in (320, 390, 768, 1280, 1920):
        page = b.new_page(viewport={"width": width, "height": 850}, accept_downloads=True)
        page.route("https://fonts.*/**", lambda r: r.abort())
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        def go(h): page.goto(URL + "#" + h); page.wait_for_selector("h1, .empty")
        def fits(tag):
            extra = page.evaluate("document.documentElement.scrollWidth - innerWidth")
            assert extra <= 0, f"{tag} overflows by {extra}px at {width}"
        go("home"); assert page.get_by_text("No analysis yet").is_visible()
        page.get_by_role("button", name="Try sample data").click()
        assert page.get_by_text("Sample data", exact=True).is_visible(); fits("home"); page.screenshot(path=SHOTS / f"home-{width}.png")
        go("optimizer")
        page.fill("#f-inputTokens", "-5"); page.get_by_role("button", name="Analyze workload").click()
        assert page.get_by_text("Input tokens must be at least 0").is_visible()
        page.get_by_role("button", name="Load example").click()
        page.fill("#f-prompt", "hello world"); assert page.get_by_text("about 4 tokens").is_visible()
        page.get_by_role("button", name="Analyze workload").click()
        page.wait_for_selector("#results")
        monthly = page.locator(".metric", has_text="Per month").locator(".value")
        before = monthly.inner_text()
        page.fill("#f-requestsPerDay", "5000"); page.get_by_role("button", name="Analyze workload").click()
        assert monthly.inner_text() != before, "results did not update"
        page.get_by_role("button", name="Save analysis").click(); fits("optimizer")
        page.locator("#results").scroll_into_view_if_needed(); page.screenshot(path=SHOTS / f"results-{width}.png")
        with page.expect_download() as d: page.get_by_role("button", name="Export CSV").click()
        assert "provider,model" in pathlib.Path(d.value.path()).read_text()
        go("history"); assert page.get_by_role("button", name="Recalculate").count() == 1; fits("history")
        page.get_by_role("button", name="Recalculate").click(); page.wait_for_selector("#results")
        go("models"); page.fill("#search", "grok"); assert page.locator(".model").count() == 2
        page.get_by_role("button", name="Add to comparison").first.click(); page.fill("#search", ""); fits("models")
        go("compare"); assert page.locator("table.compare tbody tr").count() == 1
        page.get_by_role("button", name="Clear").click(); page.get_by_role("button", name="Add the 4 cheapest eligible").click()
        assert page.locator("table.compare tbody tr").count() == 4
        page.locator("th button", has_text="Input /M").click(); page.locator("td button").first.click()
        assert page.get_by_text("Open model page").is_visible(); fits("compare")
        go("model-claude-sonnet-5-5"); assert page.locator("h1").inner_text() == "Claude Sonnet 5.5"
        page.fill("#s-inputTokens", "-1"); assert page.get_by_role("alert").is_visible(); fits("model")
        go("model-nope"); assert page.get_by_text("Model not found").is_visible()
        go("prefs"); page.get_by_role("button", name="Light").click()
        assert page.evaluate("document.documentElement.dataset.theme") == "light"; fits("prefs")
        go("methodology"); fits("methodology")
        go("optimizer"); page.screenshot(path=SHOTS / f"light-{width}.png")
        if width <= 760:
            page.get_by_role("button", name="Open navigation").click(); page.get_by_role("link", name="Model Catalog").click()
            page.wait_for_selector("#search")
        else:
            page.get_by_role("button", name="Collapse sidebar").click(); page.get_by_role("button", name="Expand sidebar").click()
        page.reload(); page.wait_for_selector("h1")
        assert not errors, errors
        print("pass", width); page.close()
    b.close()

# Security regressions: maximum volume, hostile stored data, prompt persistence.
with sync_playwright() as p:
    b = p.chromium.launch(); page = b.new_page(); errors = []
    page.route("https://fonts.*/**", lambda r: r.abort()); page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL + "#optimizer"); page.fill("#f-requestsPerDay", "100000000000")
    page.fill("#f-name", "<img src=x onerror=alert(1)>"); page.fill("#f-prompt", "secret customer text")
    page.get_by_role("button", name="Analyze workload").click(); page.wait_for_selector("#results")
    assert page.get_by_text("Something went wrong").count() == 0 and page.locator("img").count() == 0
    assert "secret customer" not in page.evaluate("localStorage.getItem('tokenpilot.v1')")
    page.evaluate("""localStorage.setItem('tokenpilot.v1', JSON.stringify({version:1,scores:null,compare:null,draft:{providers:null,prompt:5},history:[{id:'1',model:{a:1}}]}))""")
    for h in ("optimizer", "compare", "models", "history", "prefs", "home"):
        page.goto(URL + "#" + h); page.reload(); page.wait_for_selector("h1")
        assert page.get_by_text("Something went wrong").count() == 0, h
    assert not errors, errors
    print("pass security"); b.close()
