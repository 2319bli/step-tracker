"""Run with python tests/new_year.py using Playwright and Chromium."""
import json
import os
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
history = {"2025-01-01": 12000, "2026-01-01": 12000}
for offset in range(62):
    day = date(2026, 12, 1) + timedelta(days=offset)
    history[day.isoformat()] = 12000 if 15 <= offset < 46 else 0

# Exercise the portable snapshot path in an isolated origin with no network access.
html = (ROOT / "index.html").read_text().replace(
    '<script src="assets/cloud.js"></script>',
    f'<script id="imported-steps" type="application/json">{json.dumps(history)}</script>',
)


def serve(route):
    path = urlsplit(route.request.url).path
    if path == "/":
        route.fulfill(content_type="text/html", body=html)
    elif path in ("/assets/tracker.js", "/assets/tracker.css", "/assets/stats.js", "/assets/guess.js", "/assets/favicon.svg"):
        route.fulfill(path=ROOT / path[1:])
    else:
        route.abort()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(timezone_id="Europe/London")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", serve)
    page.goto("https://tracker.test/#weekly")
    page.set_default_timeout(4000)
    picker = page.locator("#week-date")
    picker.fill("2027-01-01")
    assert picker.input_value() == "2026-12-28"
    assert page.locator(".week-table .month-date").all_text_contents() == [
        "28 Dec 2026", "29 Dec 2026", "30 Dec 2026", "31 Dec 2026",
        "1 Jan 2027", "2 Jan 2027", "3 Jan 2027",
    ]
    assert page.locator(".week-totals dd").all_text_contents() == ["84,000", "12,000"]
    page.get_by_label("Next week").click()
    assert picker.input_value() == "2027-01-04"
    page.get_by_label("Previous week").click()
    assert picker.input_value() == "2026-12-28"

    assert page.evaluate("state.data.byMonth.get('2027-01')[0].average") == 12000
    assert page.evaluate("state.data.byMonth.get('2027-01').at(-1).average") == 5806
    periods = page.evaluate("livePeriods(state.data)")
    assert periods["month"] == {"month": "2026-12", "average": 192000 / 31}
    assert periods["rolling"] == dict(start="2026-12-16", end="2027-01-15", total=372000, average=12000)
    assert periods["seven"]["start"] == "2026-12-16"
    assert periods["week"]["start"] == "2026-12-21"
    # A seven-day peak offset from Monday distinguishes rolling and calendar weeks.
    assert page.evaluate("""() => {
        const raw = {...state.raw};
        for (let i=0; i<7; i++) raw[S.add('2026-12-29', i)] = 15000;
        const {seven, week} = livePeriods(S.analyse(raw));
        return [seven.start, seven.end, seven.total, week.start, week.total];
    }""") == ["2026-12-29", "2027-01-04", 105000, "2026-12-28", 102000]
    assert page.evaluate("state.data.longest") == 31
    assert page.evaluate("state.data.run") == 0
    assert page.evaluate("""() => {
        const raw = {...state.raw};
        delete raw['2027-01-01'];
        const data = S.analyse(raw);
        return [data.longest, S.bestWindow(data.rows,31).total];
    }""") == [16, 192000]

    page.get_by_role("link", name="Records", exact=True).click()
    legend = page.locator('[aria-label="Record years"]')
    assert legend.locator("span").all_text_contents() == ["2025 · Diagonal", "2026 · Solid", "2027 · Dots"]
    bars = page.locator(".chart > rect").evaluate_all(
        "nodes => nodes.slice(0,3).map(n => [n.getAttribute('fill'), n.getAttribute('width')])"
    )
    assert {fill for fill, _ in bars} == {"url(#record-2025-25d2c8)", "#25d2c8", "url(#record-2027-25d2c8)"}
    assert len({width for _, width in bars}) == 1
    assert page.locator("#record-2027-25d2c8 circle").count() == 1
    assert page.evaluate("[...state.data.recordCounts.values()].reduce((a,b)=>a+b)") == 33
    page.locator(".chart").focus()
    assert "1 Jan 2027" in page.locator(".chart-tooltip").inner_text()
    page.set_viewport_size({"width": 375, "height": 812})
    assert legend.evaluate("el => el.scrollWidth <= el.clientWidth")

    # The latest outright record is 15 January. Its badge expires even if the log stops.
    badge = page.locator("table .pill")
    latest = page.locator("td").filter(has_text="15 Jan 2027")
    for day, visible in [
        ("2027-01-14", False), ("2027-01-15", True),
        ("2027-02-14", True), ("2027-02-15", False),
    ]:
        page.clock.set_fixed_time(day + "T12:00:00Z")
        page.evaluate("render()")
        assert latest.count() == 1
        assert badge.count() == int(visible), day
        assert latest.locator(".pill").all_text_contents() == (["New"] if visible else [])

    assert not errors, errors
    browser.close()
    print("New Year checks passed")
