// Run with Playwright installed: node scripts/browser-smoke.cjs
// This deliberately intercepts every request and uses synthetic CRM state only.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    let state = { schemaVersion: 6, companies: [], contacts: [], sites: [], equipment: [], opportunities: [], tasks: [], activities: [], settings: {} };
    let saves = 0, aiCalls = 0;
    const errors = [];
    await context.route("**/*", async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.hostname !== "fsi.test") return route.abort();
      const json = body => route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
      if (url.pathname === "/api/state") {
        if (req.method() === "PUT") { state = req.postDataJSON().state; saves++; }
        return json({ state, exists: true, version: "test-" + saves });
      }
      if (url.pathname === "/api/assistant") {
        if (req.method() === "POST") { aiCalls++; return json({ result: { summary: "Synthetic AI response", emailSubject: "Test", emailBody: "Test only", nextActions: [] } }); }
        return json({ configured: true, model: "mock", demoEnabled: false });
      }
      if (url.pathname === "/api/email-status") return json({ emailConfigured: false, setupRequired: true });
      if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 404, body: "Test endpoint not implemented" });
      const file = path.join(__dirname, "../src", url.pathname === "/" ? "index.html" : url.pathname);
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: "Missing file" });
      return route.fulfill({ path: file, contentType: ({ ".js": "application/javascript", ".html": "text/html", ".css": "text/css" })[path.extname(file)] || "text/plain" });
    });
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.message));
    await page.goto("http://fsi.test/");
    await page.locator("#page h1").waitFor();
    for (const view of ["crm", "farming", "pipeline", "calendar", "equipment", "settings", "work"]) {
      await page.locator('.nav[data-view="' + view + '"]').click();
      await page.locator("#page h1").waitFor();
      console.log("PASS navigation: " + view);
    }
    await page.locator("#new-button").click();
    await page.locator('[data-create="prospect"]').click();
    await page.locator('[data-draft="company"]').fill("QA TEST ONLY");
    await page.locator('[data-draft="contact"]').fill("Synthetic Contact");
    await page.locator('[data-draft="email"]').fill("test@example.invalid");
    await page.locator("[data-step-next]").click();
    await page.getByText("Prospect saved", { exact: true }).waitFor();
    assert.equal(state.companies.length, 1);
    assert.equal(state.contacts.length, 1);
    assert.equal(state.tasks.length, 1);
    assert.equal(saves, 1);
    console.log("PASS single prospect creation and linked task");
    await page.locator("[data-view-created]").click();
    await page.locator("[data-task-complete]").first().click();
    await page.waitForFunction(() => document.querySelector("#save-status").textContent.includes("Saved"));
    assert.equal(state.tasks[0].status, "completed");
    console.log("PASS task completion");
    await page.locator('.nav[data-view="work"]').click();
    await page.locator('.nav[data-view="crm"]').click();
    assert.ok((await page.locator("#page").innerText()).includes("QA TEST ONLY"));
    console.log("PASS company remains visible");
    const copilot = await context.newPage();
    copilot.on("pageerror", e => errors.push(e.message));
    await copilot.goto("http://fsi.test/copilot.html?companyId=" + state.companies[0].id);
    await copilot.waitForFunction(() => document.querySelector("#company").value.length > 0);
    const aiRequest = copilot.waitForRequest(req => req.url().endsWith("/api/assistant") && req.method() === "POST");
    await copilot.locator("[data-ai]").first().click();
    await aiRequest;
    await copilot.waitForTimeout(600);
    assert.equal(aiCalls, 1);
    console.log("PASS Copilot action invokes simulated AI once");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("#mobile-menu").click();
    await page.locator('.nav[data-view="work"]').click();
    console.log("PASS mobile navigation");
    assert.deepEqual(errors, []);
    console.log("PASS zero uncaught browser errors");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
