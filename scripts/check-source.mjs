import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const jsFiles = [
  "src/app.js",
  "src/crm.js",
  "src/service-coverage.js",
  "src/account-locations.js",
  "src/account-map.js",
  "src/copilot.js",
  "src/email.js",
  "src/road.js",
  "src/api/email-status.js",
  "src/radar.js",
  "src/revenue.js",
  "src/market.js",
  "src/api/market.js",
  "src/performance-ui.js",
  "src/commercial-loop.js",
  "src/supercharge.js",
  "src/intelligence-lab.js",
  "src/intelligence-sw.js",
  "foundation/demo-server.mjs",
  "foundation/store.mjs"
];

for (const file of jsFiles) {
  execFileSync(process.execPath, ["--check", file], { stdio: "inherit" });
  console.log("Syntax OK:", file);
}

const pkg = JSON.parse(readFileSync("src/package.json", "utf8"));
const vercel = JSON.parse(readFileSync("src/vercel.json", "utf8"));
const index = readFileSync("src/index.html", "utf8");
const crm = readFileSync("src/crm.js", "utf8");
const css = readFileSync("src/style.css", "utf8");

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

assert(/^\d+\.\d+\.\d+$/.test(pkg.version), "Package must use a semantic version");
assert(index.includes("v"+pkg.version), "Main page must match the package version");
assert(index.includes("<span>Prospecting</span>"), "Main navigation must identify Prospecting");
assert(index.includes("<span>Accounts</span>"), "Main navigation must retain Accounts");
assert(crm.includes('$$("[data-task-complete]").forEach'), "All Complete controls must be bound");
assert(crm.includes('$$("[data-task-open]").forEach'), "All Open controls must be bound");
assert(crm.includes("async function saveInteraction"), "Company interaction save handler missing");
assert(crm.includes("async function completeTask"), "Task completion handler must be async");
assert(/data-create="site"[^\n]*?＋ Add site<\/button><\/div>/.test(crm), "Company action bar HTML must be closed");
assert(crm.includes("company-snapshot"), "Company 360 summary missing");
assert(crm.includes("if(t.dataset.view){go(t.dataset.view);return;}"), "Delegated navigation missing");
assert(!crm.includes('$(".nav").forEach(x=>x.addEventListener("click"'), "Duplicate navigation binding");
assert(!crm.includes('$("#new-button").addEventListener("click"'), "Duplicate New button binding");
for (const file of jsFiles) {
  const source = readFileSync(file, "utf8");
  assert(!/(^|[^$])\$\([^\n)]*\)\.(?:forEach|filter|map|some|find)\(/m.test(source), "Single-element selector used as an array: " + file);
}
assert(readFileSync("src/copilot.js", "utf8").includes('$("[data-ai]").forEach(b=>b.addEventListener'), "AI action buttons are not bound");
assert(crm.includes('heading("Prospecting","New businesses'), "Prospecting view heading missing");
assert(css.includes(".company-snapshot"), "Company 360 styles missing");
assert(Object.keys(vercel.functions || {}).includes("api/state.js"), "State API function config missing");

const missingApis = ["assistant.js", "demo-company.js", "send-email.js", "state.js"]
  .filter(name => !existsSync("src/api/" + name));
console.log("Static source checks passed.");
if (missingApis.length) {
  console.error("Source recovery still incomplete for deployed API handlers:", missingApis.join(", "));
  if (process.argv.includes("--release")) process.exitCode = 1;
}
