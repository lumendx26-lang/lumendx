"""
Renders the LumenDx documentation HTML files to PDF with Chromium (Playwright).

Usage:  python docs/tools/build_pdfs.py
Output: docs/LumenDx_Product_Documentation.pdf, docs/LumenDx_User_Walkthrough.pdf
Run capture_screenshots.py first if the app's screens have changed.
"""
from pathlib import Path

from playwright.sync_api import sync_playwright

TOOLS = Path(__file__).resolve().parent
DOCS = TOOLS.parent

DOCUMENTS = [
    ("product_documentation.html", "LumenDx_Product_Documentation.pdf", "Product Documentation"),
    ("user_walkthrough.html", "LumenDx_User_Walkthrough.pdf", "User Walkthrough"),
]

HEADER = """<div style="width:100%;font-size:7.5px;font-family:Segoe UI,Arial;color:#94a3b8;padding:0 16mm;display:flex;justify-content:space-between">
<span><b style="color:#0f2a43">LumenDx</b> · {title}</span><span>Illuminating every scan</span></div>"""
FOOTER = """<div style="width:100%;font-size:7.5px;font-family:Segoe UI,Arial;color:#94a3b8;padding:0 16mm;display:flex;justify-content:space-between">
<span>© 2026 LumenDx · AI-assisted decision support — not a diagnosis</span>
<span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>"""


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        for source, target, title in DOCUMENTS:
            page.goto((TOOLS / source).as_uri(), wait_until="networkidle")
            page.evaluate("document.fonts.ready")
            page.wait_for_function("Array.from(document.images).every(i => i.complete)")
            out = DOCS / target
            page.pdf(
                path=str(out),
                format="A4",
                print_background=True,
                display_header_footer=True,
                header_template=HEADER.format(title=title),
                footer_template=FOOTER,
                margin={"top": "18mm", "bottom": "18mm", "left": "16mm", "right": "16mm"},
            )
            print(f"Saved {out} ({out.stat().st_size / 1e6:.1f} MB)")
        browser.close()


if __name__ == "__main__":
    main()
