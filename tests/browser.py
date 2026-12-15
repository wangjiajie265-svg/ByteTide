"""Offline interaction and CSV round-trip checks."""
import argparse
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("html", type=Path, nargs="?", default=root/"dist/ByteTide.html")
parser.add_argument("--channel", default="chromium")
parser.add_argument("--screens", type=Path)
args = parser.parse_args()

with tempfile.TemporaryDirectory() as scratch, sync_playwright() as p:
    browser = p.chromium.launch(channel=args.channel, headless=True)
    page = browser.new_page(viewport={"width": 1400, "height": 1030}, offline=True)
    errors, network = [], []
    page.set_default_timeout(9000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: network.append(r.url) if r.url.startswith("http") else None)
    page.goto(args.html.resolve().as_uri())

    def screenshot(name):
        if args.screens:
            page.wait_for_timeout(130)
            page.screenshot(path=args.screens/name, full_page=True)

    assert page.inner_text("#payload").strip() == "{}"
    assert page.locator("#datasets button").count() == 3
    assert page.is_enabled("#use")
    screenshot("preview.png")
    for width in [1100, 885, 750, 600, 390, 320]:
        page.set_viewport_size({"width": width, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth") == width
        if width == 390:
            screenshot("mobile.png")
    page.set_viewport_size({"width": 1400, "height": 1030})
    page.locator("#datasets button").nth(1).click()
    assert page.is_disabled("#use")
    screenshot("batched.png")
    page.click("#rate")
    page.focus("#graph")
    page.keyboard.press("ArrowLeft")
    assert page.is_visible("#tip")
    with page.expect_download() as event:
        page.click("#save")
    path = Path(scratch)/"input.csv"
    event.value.save_as(path)
    amount = page.inner_text("#got")
    page.locator("#datasets button").last.click()
    assert page.is_enabled("#use")
    page.set_input_files("#file", path)
    page.locator("#use:disabled").wait_for()
    assert page.inner_text("#got") == amount
    page.set_input_files("#file", {"name": "custom.csv", "mimeType": "text/csv",
                                   "buffer": b"seconds,done,total\n0,0,7200000000\n10,0,7200000000\n"})
    page.locator("#got", has_text="0 B").wait_for()
    page.fill("#hours", "2")
    page.fill("#what", "2")
    assert page.inner_text("#need") == "1.00 MB/s"
    assert "1 " in page.inner_text("#slack")
    page.fill("#what", ".1")
    assert "6.48 GB" in page.inner_text("#slack")
    page.set_input_files("#file", {"name": "bad.csv", "mimeType": "text/csv", "buffer": b"invalid"})
    page.locator("#error").wait_for()
    assert page.inner_text("#need") == "1.00 MB/s"
    assert not errors and not network, (errors, network)
    browser.close()
    print("PASS: offline, responsive, model gating, chart, CSV, deadlines and failed import recovery")
