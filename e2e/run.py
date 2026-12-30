"""Browser test of the whole site with three users. Google's sign-in button is faked.

    pip install -r backend/requirements.txt playwright && playwright install chromium
    (cd frontend && npm install) && python e2e/run.py

Uses ports 8000 and 5173, which must be free.
"""

import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
WEB, API = "http://localhost:5173", "http://localhost:8000"
SHOTS = ROOT / "e2e" / "screenshots"
FAKE_GOOGLE = """
window.google = { accounts: { id: {
  initialize(config) { this.callback = config.callback; },
  renderButton(parent) {
    const button = document.createElement('button');
    button.textContent = 'Sign in with Google';
    button.onclick = async () => {
      const name = localStorage.getItem('e2e-name');
      const reply = await fetch('%s/test/token?name=' + name);
      this.callback(await reply.json());
    };
    parent.appendChild(button);
  },
} } };
""" % API


def wait_for(url):
    for _ in range(100):
        try:
            urllib.request.urlopen(url)
            return
        except OSError:
            time.sleep(0.2)
    raise SystemExit(f"{url} did not start")


def flow(browser):
    errors = []

    def person(name, width, height):
        context = browser.new_context(viewport={"width": width, "height": height})
        context.route("https://accounts.google.com/gsi/client", lambda route: route.fulfill(
            content_type="text/javascript", body=FAKE_GOOGLE))
        context.add_init_script(f"localStorage.setItem('e2e-name', '{name}')")
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("dialog", lambda dialog: dialog.accept())
        return page

    def button(page, name):
        return page.get_by_role("button", name=name, exact=True)

    def tab(page, name):
        page.locator("nav").get_by_role("button", name=name).click()

    def sign_in(page, url):
        page.goto(url)
        button(page, "Sign in with Google").click()

    def invite_link():
        tab(asha, "members")
        return asha.get_by_label("Invite link").input_value()

    asha = person("Asha", 1280, 800)
    bala = person("Bala", 360, 780)
    chitra = person("Chitra", 360, 780)

    sign_in(asha, WEB)
    asha.get_by_label("New group name").fill("Room 12")
    button(asha, "Create").click()
    expect(asha.get_by_role("heading", name="Room 12")).to_be_visible()
    first_link = invite_link()

    sign_in(bala, first_link)
    button(bala, "Join group").click()
    expect(bala.get_by_role("heading", name="Room 12")).to_be_visible()

    asha.reload()
    button(asha, "Add expense").click()
    asha.get_by_label("Description").fill("Groceries")
    asha.get_by_label("Amount (₹)").fill("500")
    asha.get_by_label("Custom amounts").check()
    asha.get_by_role("textbox", name="Asha").fill("200")
    asha.get_by_role("textbox", name="Bala").fill("300")
    button(asha, "Save expense").dblclick()
    tab(asha, "expenses")
    expect(asha.locator("li").filter(has_text="Groceries")).to_have_count(1)
    button(asha, "Edit").click()
    asha.get_by_label("Description").fill("Mess groceries")
    button(asha, "Save expense").click()
    expect(asha.get_by_text("Mess groceries", exact=True)).to_be_visible()

    bala.reload()
    tab(bala, "members")
    button(bala, "Leave group").click()
    expect(bala.get_by_text("You still owe ₹300")).to_be_visible()
    tab(bala, "balances")
    button(bala, "Settle up").click()
    button(bala, "Record").click()
    expect(bala.get_by_text("waiting to be confirmed")).to_be_visible()
    asha.reload()
    tab(asha, "balances")
    button(asha, "Confirm").click()
    expect(asha.get_by_text("Everyone is settled up.")).to_be_visible()
    asha.screenshot(path=SHOTS / "desktop-balances.png")
    tab(asha, "expenses")
    with asha.expect_download() as download:
        button(asha, "Export CSV").click()
    assert "Mess groceries" in Path(download.value.path()).read_text(encoding="utf-8-sig")

    tab(asha, "members")
    button(asha, "Reset link").click()
    expect(asha.get_by_label("Invite link")).not_to_have_value(first_link)
    sign_in(chitra, first_link)
    expect(chitra.get_by_text("This invite link is not valid.")).to_be_visible()
    chitra.goto(invite_link())
    button(chitra, "Join group").click()
    expect(chitra.get_by_role("heading", name="Room 12")).to_be_visible()

    asha.reload()
    tab(asha, "members")
    asha.screenshot(path=SHOTS / "desktop-members.png")
    button(asha, "Remove Chitra").click()
    expect(button(asha, "Remove Chitra")).to_have_count(0)
    chitra.reload()
    expect(chitra.get_by_text("Group not found.")).to_be_visible()

    tab(bala, "members")
    bala.screenshot(path=SHOTS / "phone-members.png")
    button(bala, "Leave group").click()
    expect(bala.get_by_text("No groups yet.")).to_be_visible()

    asha.reload()
    tab(asha, "expenses")
    expect(asha.get_by_text("Includes someone who left")).to_be_visible()
    asha.screenshot(path=SHOTS / "desktop-expenses.png")
    asha.goto(WEB)
    expect(asha.get_by_text("1 member", exact=True)).to_be_visible()
    asha.screenshot(path=SHOTS / "desktop-groups.png")

    asha.get_by_text("Room 12").click()
    tab(asha, "members")
    asha.get_by_label("Group name").fill("Flat 3")
    button(asha, "Rename").click()
    expect(asha.get_by_role("heading", name="Flat 3")).to_be_visible()
    button(asha, "Delete group").click()
    expect(asha.get_by_text("No groups yet.")).to_be_visible()

    for page in (asha, bala, chitra):
        width = page.viewport_size["width"]
        assert page.evaluate("document.documentElement.scrollWidth") <= width, "page scrolls sideways"
    assert not errors, errors


def main():
    SHOTS.mkdir(exist_ok=True)
    frontend = ROOT / "frontend"
    build = tempfile.mkdtemp()
    env = os.environ | {"VITE_GOOGLE_CLIENT_ID": "e2e-client", "VITE_DEV_LOGIN": "false",
                        "VITE_API_URL": API}
    vite = str(frontend / "node_modules" / "vite" / "bin" / "vite.js")
    subprocess.run(["node", vite, "build", "--outDir", build, "--emptyOutDir"], cwd=frontend, env=env, check=True,
                   stdout=subprocess.DEVNULL)
    python = os.environ.get("BACKEND_PYTHON", sys.executable)
    servers = [
        subprocess.Popen([python, str(ROOT / "e2e" / "serve_api.py")]),
        subprocess.Popen(["node", vite, "preview", "--outDir", build, "--port", "5173", "--strictPort"], cwd=frontend,
                         stdout=subprocess.DEVNULL),
    ]
    try:
        wait_for(f"{API}/api/health")
        wait_for(WEB)
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=os.environ.get("CHROME_PATH"))
            flow(browser)
            browser.close()
        print("E2E PASSED")
    finally:
        for server in servers:
            server.terminate()


if __name__ == "__main__":
    main()
