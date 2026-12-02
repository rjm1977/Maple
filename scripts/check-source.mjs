import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const jsFiles = [
  "src/app.js",
  "src/crm.js",
  "src/copilot.js",
  "src/email.js",
  "src/road.js",
  "src/api/email-status.js"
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

assert(pkg.version === "0.14.4", "Package version must be 0.14.4");
assert(index.includes("v0.14.4"), "Main page must show v0.14.4");
assert(index.includes("<span>Prospecting</span>"), "Main navigation must identify Prospecting");
assert(index.includes("<span>Accounts</span>"), "Main navigation must retain Accounts");
assert(crm.includes('$$("[data-task-complete]").forEach'), "All Complete controls must be bound");
assert(crm.includes('$$("[data-task-open]").forEach'), "All Open controls must be bound");
assert(crm.includes("async function saveInteraction"), "Company interaction save handler missing");
assert(crm.includes("async function completeTask"), "Task completion handler must be async");
assert(crm.includes(`data-create="site">＋ Add site</button></div>'`), "Company action bar HTML must be closed");
assert(crm.includes("company-snapshot"), "Company 360 summary missing");
assert(crm.includes('$$("[data-view]").filter'), "All page view controls must use the multi-element selector");
assert(!/(^|[^$])\$\("\[data-view\]"\)\.filter/.test(crm), "A single-element selector must not be used for the page view list");
assert(crm.includes('heading("Prospecting","New businesses'), "Prospecting view heading missing");
assert(css.includes(".company-snapshot"), "Company 360 styles missing");
assert(Object.keys(vercel.functions || {}).includes("api/state.js"), "State API function config missing");

const missingApis = ["assistant.js", "demo-company.js", "send-email.js", "state.js"]
  .filter(name => !existsSync("src/api/" + name));
console.log("Static source checks passed.");
if (missingApis.length) {
  console.log("Source recovery still incomplete for deployed API handlers:", missingApis.join(", "));
}
