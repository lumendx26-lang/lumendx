"""
Captures screenshots of every LumenDx screen for the documentation PDFs.

Prerequisites: local stack running (npm run db:local, backend npm run dev, frontend npm run dev)
and demo data seeded (npm run seed:demo).

Usage:  python docs/tools/capture_screenshots.py <path-to-backend-log>
The backend log is needed to read the OTP codes printed in development mode.
"""
import io
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

import fitz  # PyMuPDF - renders the PDF report pages to images
from PIL import Image, ImageFilter
from playwright.sync_api import sync_playwright

WEB = "http://localhost:5173"
API = "http://localhost:5000/api"
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "assets" / "screenshots"
DEMO_IMAGES = ROOT / "backend" / "demo-data" / "images"
PASSWORD = "Demo@1234"
BACKEND_LOG = Path(sys.argv[1]) if len(sys.argv) > 1 else None
OUT.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------- API helpers
def api(path, token=None, method="GET", body=None, raw=False):
    request = urllib.request.Request(API + path, method=method)
    if token:
        request.add_header("Authorization", f"Bearer {token}")
    data = None
    if body is not None:
        request.add_header("Content-Type", "application/json")
        data = json.dumps(body).encode()
    with urllib.request.urlopen(request, data=data, timeout=120) as response:
        payload = response.read()
    return payload if raw else json.loads(payload)


def token_for(email):
    return api("/auth/login", method="POST", body={"email": email, "password": PASSWORD})["token"]


def latest_otp(email):
    for _ in range(30):
        text = BACKEND_LOG.read_text(encoding="utf-8", errors="ignore")
        blocks = [b for b in text.split("[email:dev]") if f"Email to {email}" in b]
        if blocks:
            match = re.search(r"Your code: (\d{6})", blocks[-1])
            if match:
                return match.group(1)
        time.sleep(1)
    raise RuntimeError(f"No OTP found in backend log for {email}")


# ---------------------------------------------------------------- browser helpers
def shot(page, name, full=False, wait=600, clip=None):
    page.wait_for_timeout(wait)
    path = OUT / f"{name}.png"
    page.screenshot(path=str(path), full_page=full, clip=clip)
    print("  saved", path.name)


def login(page, email):
    page.evaluate("localStorage.clear()")
    page.goto(f"{WEB}/login")
    page.fill("input[type=email]", email)
    page.fill("input[type=password]", PASSWORD)
    page.get_by_role("button", name="Log in").click()
    page.wait_for_url("**/dashboard")
    page.wait_for_selector(".stat-card")


def wait_results(page):
    page.wait_for_selector(".verdict-card, .analyse-cta, .quality-gate", timeout=120000)
    page.wait_for_timeout(1500)


def main():
    doctor = token_for("doctor@lumendx.demo")
    images = api("/images?limit=60", doctor)["images"]
    by = {}
    for img in images:
        by.setdefault((img["patient"]["fullName"], img["modality"]), []).append(img)
    ravi_xrays = sorted(by[("Ravi Kumar", "xray")], key=lambda i: i["studyDate"])
    meena_mri = by[("Meena Iyer", "mri")][0]
    suresh_ct = by[("Suresh Reddy", "ct")][0]
    lakshmi_us = by[("Lakshmi Nair", "ultrasound")][0]
    ravi_id = ravi_xrays[0]["patient"]["_id"]

    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        page = context.new_page()
        page.goto(WEB)

        # ------------------------------------------------ authentication
        print("Authentication screens")
        page.goto(f"{WEB}/login")
        shot(page, "auth_01_login")
        page.fill("input[type=email]", "doctor@lumendx.demo")
        page.fill("input[type=password]", PASSWORD)
        shot(page, "auth_02_login_filled")

        page.goto(f"{WEB}/signup")
        shot(page, "auth_03_signup_empty")
        email = f"new.doctor.{int(time.time())}@example.com"
        page.get_by_role("button", name=re.compile("^Doctor")).click()
        inputs = page.locator("form input")
        page.get_by_placeholder("Dr. Ananya Rao").fill("Dr. Kavya Shetty")
        page.get_by_placeholder("you@hospital.org").fill(email)
        page.get_by_placeholder("+91 98765 43210").fill("+91 90000 12345")
        page.get_by_placeholder("Institution name").fill("City General Hospital")
        page.get_by_placeholder("e.g. Pulmonology").fill("Internal Medicine")
        page.get_by_placeholder("Registration number").fill("KMC-55821")
        passwords = page.locator("input[type=password]")
        passwords.nth(0).fill("Kavya@2026")
        passwords.nth(1).fill("Kavya@2026")
        shot(page, "auth_04_signup_filled", full=True)
        page.get_by_role("button", name="Create account").click()
        page.wait_for_selector(".otp-input")
        shot(page, "auth_05_otp_screen")
        code = latest_otp(email)
        page.locator(".otp-input input").first.click()
        page.keyboard.type(code)
        shot(page, "auth_06_otp_filled")
        page.get_by_role("button", name="Verify & continue").click()
        page.wait_for_url("**/dashboard")
        shot(page, "auth_07_new_account_dashboard")

        page.evaluate("localStorage.clear()")
        page.goto(f"{WEB}/forgot-password")
        shot(page, "auth_08_forgot_email")
        page.fill("input[type=email]", email)
        page.get_by_role("button", name="Send reset code").click()
        page.wait_for_selector(".otp-input")
        code = latest_otp(email)
        page.locator(".otp-input input").first.click()
        page.keyboard.type(code)
        pw = page.locator("input[type=password]")
        pw.nth(0).fill("Kavya@2027")
        pw.nth(1).fill("Kavya@2027")
        shot(page, "auth_09_forgot_reset")

        # ------------------------------------------------ doctor
        print("Doctor screens")
        login(page, "doctor@lumendx.demo")
        shot(page, "doc_01_dashboard", full=True)
        page.goto(f"{WEB}/patients")
        page.wait_for_selector(".data-table")
        shot(page, "doc_02_patients")
        page.get_by_role("button", name="New patient").click()
        page.wait_for_selector(".modal")
        modal = page.locator(".modal")
        modal.locator("input").nth(0).fill("Sanjay Gupta")
        modal.locator("input[type=date]").fill("1982-06-18")
        modal.locator("select").nth(0).select_option("male")
        modal.locator("select").nth(1).select_option("A+")
        modal.locator("input").nth(2).fill("+91 90000 67890")
        modal.locator("textarea").fill("Hypertension. Shortness of breath on exertion.")
        shot(page, "doc_03_new_patient_modal")
        page.get_by_role("button", name="Register patient").click()
        page.wait_for_url(re.compile(r".*/patients/[a-f0-9]{24}$"))
        page.wait_for_timeout(1200)
        shot(page, "doc_04_new_patient_detail")

        page.goto(f"{WEB}/patients/{ravi_id}")
        page.wait_for_selector(".trend-chart")
        shot(page, "doc_05_patient_detail_trend", full=True, wait=2500)

        # upload workflow
        page.goto(f"{WEB}/upload")
        page.wait_for_selector(".patient-result")
        shot(page, "doc_06_upload_step1_search", wait=1000)
        page.get_by_placeholder(re.compile("Search by patient ID")).fill("Sanjay")
        page.wait_for_timeout(1200)
        shot(page, "doc_07_upload_search_result")
        page.locator(".patient-result").first.click()
        page.wait_for_selector(".verify-check")
        shot(page, "doc_08_upload_patient_details", full=True)
        page.locator(".verify-check input").check()
        page.get_by_role("button", name=re.compile("X-Ray")).click()
        page.get_by_placeholder(re.compile("Chest PA")).fill("Chest PA")
        page.get_by_placeholder(re.compile("Symptoms")).fill("Shortness of breath, rule out pneumonia.")
        page.locator("input[type=file]").set_input_files(str(DEMO_IMAGES / "chest-xray.jpg"))
        page.wait_for_selector(".file-preview")
        shot(page, "doc_09_upload_ready", full=True)
        page.get_by_role("button", name="Upload scan").click()
        page.wait_for_url(re.compile(r".*/scans/[a-f0-9]{24}$"))
        page.wait_for_selector(".analyse-cta")
        shot(page, "doc_10_ready_for_analysis", wait=1500)
        page.get_by_role("button", name="Analyse image").click()
        page.wait_for_timeout(300)
        shot(page, "doc_11_analysing", wait=100)
        wait_results(page)
        shot(page, "doc_12_analysis_result", wait=2500)
        shot(page, "doc_13_analysis_full", full=True, wait=500)

        # blurry image -> quality gate
        blurred = OUT.parent / "blurred-demo.jpg"
        Image.open(DEMO_IMAGES / "chest-xray.jpg").convert("L").filter(ImageFilter.GaussianBlur(9)).save(blurred, quality=90)
        page.goto(f"{WEB}/upload")
        page.get_by_placeholder(re.compile("Search by patient ID")).fill("Sanjay")
        page.wait_for_timeout(1200)
        page.locator(".patient-result").first.click()
        page.locator(".verify-check input").check()
        page.get_by_role("button", name=re.compile("X-Ray")).click()
        page.get_by_placeholder(re.compile("Chest PA")).fill("Chest PA")
        page.locator("input[type=file]").set_input_files(str(blurred))
        page.wait_for_selector(".file-preview")
        page.get_by_role("button", name="Upload scan").click()
        page.wait_for_selector(".analyse-cta")
        page.get_by_role("button", name="Analyse image").click()
        page.wait_for_selector(".quality-gate.failed")
        shot(page, "doc_14_quality_gate_failed", wait=1000)
        page.get_by_role("button", name="Analyse anyway").click()
        wait_results(page)
        shot(page, "doc_15_analysed_anyway", wait=2000)

        # existing studies: brain MRI with views
        page.goto(f"{WEB}/scans/{meena_mri['_id']}")
        wait_results(page)
        shot(page, "doc_16_mri_heatmap", wait=2500)
        page.get_by_role("button", name="Original").click()
        page.locator(".finding-item").first.click()
        shot(page, "doc_17_mri_finding_highlight", wait=1200)
        page.get_by_role("button", name="Compare").click()
        shot(page, "doc_18_mri_compare", wait=1500)
        page.locator(".model-insights").scroll_into_view_if_needed()
        shot(page, "doc_19_specialist_panel", wait=800)

        # progression on Ravi follow-up
        page.goto(f"{WEB}/scans/{ravi_xrays[-1]['_id']}")
        wait_results(page)
        page.locator(".progression-panel").scroll_into_view_if_needed()
        shot(page, "doc_20_progression", wait=800)

        page.goto(f"{WEB}/scans/{suresh_ct['_id']}")
        wait_results(page)
        shot(page, "doc_21_kidney_ct", wait=2500)
        page.goto(f"{WEB}/scans/{lakshmi_us['_id']}")
        wait_results(page)
        shot(page, "doc_22_breast_us", wait=2500)

        # chatbot
        page.goto(f"{WEB}/scans/{meena_mri['_id']}")
        wait_results(page)
        page.get_by_role("button", name="Open Lumi assistant").click()
        page.wait_for_selector(".chat-panel")
        shot(page, "doc_23_chat_open", wait=800)
        page.locator(".chat-suggestions button").first.click()
        page.wait_for_selector(".chat-bubble.assistant:not(.typing)", timeout=60000)
        shot(page, "doc_24_chat_answer", wait=1200)
        page.locator(".chat-input input").fill("What is a confidence score?")
        page.keyboard.press("Enter")
        page.wait_for_function("document.querySelectorAll('.chat-bubble.assistant:not(.typing)').length >= 2", timeout=60000)
        shot(page, "doc_25_chat_followup", wait=1200)
        page.locator(".chat-header button").click()

        page.goto(f"{WEB}/scans")
        page.wait_for_selector(".scan-card")
        shot(page, "doc_26_scan_library", wait=3000)
        page.goto(f"{WEB}/ai-models")
        page.wait_for_selector(".model-card")
        shot(page, "doc_27_ai_models", full=True)
        page.goto(f"{WEB}/profile")
        page.wait_for_selector(".profile-summary")
        shot(page, "doc_28_profile")

        # report PDF pages
        report = api(f"/analyses/{api('/images/' + meena_mri['_id'], doctor)['image']['latestAnalysis']['_id']}/report", doctor, raw=True)
        (OUT.parent / "sample-report.pdf").write_bytes(report)
        pdf = fitz.open(stream=report, filetype="pdf")
        for index, pdf_page in enumerate(pdf):
            pdf_page.get_pixmap(dpi=110).save(str(OUT / f"report_page_{index + 1}.png"))
            print("  saved", f"report_page_{index + 1}.png")

        # ------------------------------------------------ radiologist
        print("Radiologist screens")
        login(page, "radiologist@lumendx.demo")
        shot(page, "rad_01_dashboard")
        page.goto(f"{WEB}/scans/{suresh_ct['_id']}")
        wait_results(page)
        section = page.locator(".result-section", has_text="Explanation for")
        section.scroll_into_view_if_needed()
        section.get_by_role("button", name="Patient").click()
        shot(page, "rad_02_audience_switch", wait=800)

        # ------------------------------------------------ patient
        print("Patient screens")
        login(page, "patient@lumendx.demo")
        shot(page, "pat_01_dashboard", full=True)
        page.get_by_role("link", name="My Health Record").click()
        page.wait_for_selector(".trend-chart")
        shot(page, "pat_02_health_record", full=True, wait=2500)
        page.get_by_role("link", name="My Scans").click()
        page.wait_for_selector(".scan-card")
        shot(page, "pat_03_my_scans", wait=2500)
        page.goto(f"{WEB}/scans/{ravi_xrays[-1]['_id']}")
        wait_results(page)
        shot(page, "pat_04_result", wait=2500)
        page.locator(".result-section", has_text="Explanation for").scroll_into_view_if_needed()
        shot(page, "pat_05_explanation", wait=800)

        # ------------------------------------------------ medical student
        print("Student screens")
        login(page, "student@lumendx.demo")
        shot(page, "stu_01_dashboard")
        page.goto(f"{WEB}/patients")
        page.wait_for_selector(".data-table")
        shot(page, "stu_02_case_records", wait=1000)
        page.goto(f"{WEB}/scans/{meena_mri['_id']}")
        wait_results(page)
        shot(page, "stu_03_case_view", wait=2500)
        page.locator(".result-section", has_text="Explanation for").scroll_into_view_if_needed()
        shot(page, "stu_04_explanation", wait=800)

        # ------------------------------------------------ researcher
        print("Researcher screens")
        login(page, "researcher@lumendx.demo")
        shot(page, "res_01_dashboard")
        page.goto(f"{WEB}/scans/{lakshmi_us['_id']}")
        wait_results(page)
        page.locator(".result-section", has_text="Explanation for").scroll_into_view_if_needed()
        shot(page, "res_02_explanation", wait=800)
        page.goto(f"{WEB}/ai-models")
        page.wait_for_selector(".model-card")
        shot(page, "res_03_ai_models", wait=800)

        # mobile view
        mobile = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        m = mobile.new_page()
        m.goto(f"{WEB}/login")
        shot(m, "mobile_01_login")
        m.fill("input[type=email]", "doctor@lumendx.demo")
        m.fill("input[type=password]", PASSWORD)
        m.get_by_role("button", name="Log in").click()
        m.wait_for_url("**/dashboard")
        shot(m, "mobile_02_dashboard", wait=1500)
        browser.close()


if __name__ == "__main__":
    main()
