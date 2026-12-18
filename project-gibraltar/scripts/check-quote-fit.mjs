#!/usr/bin/env node
// Regression guard for the Hangcha "Breeze" quote-PDF pipeline.
//
// Why this exists: on 2026-12-18, 109 quote-ready Hangcha units all shared a
// Cab spec value from supplier wording that was too long to fit the quote
// PDF's spec-value column, so *every* one of them threw
// "Value too long for quote: Cab" instead of producing a PDF. Nothing
// automated caught it — it was found by manually clicking through the UI.
// This script re-derives the real production spec values for every known
// Breeze model+spec combination and checks they still fit the PDF layout,
// using pdf-lib's real Helvetica metrics (the same font the PDF is built
// with), so a future change to supplier wording, the shortening rules, or
// the PDF layout constants can't silently reintroduce that failure.
//
// Scope: this covers the free-text "Breeze" supplier-wording tier
// (src/index.js's module-level rowValue()/displayValue(), fed from
// quote_records) — the tier where the actual bug lived, because its values
// come from unpredictable supplier documents rather than curated rules.
// It does NOT yet cover the family_rules-driven tier (familyDraft()'s
// rowValue2, for XE/XC/XF models) or the Logisnext commercial-package
// tier, whose values are rule-authored and were checked by hand this
// session with no issues found. Worth extending this script to those if
// they ever grow their own free-text, supplier-sourced fields.
//
// How it stays honest: rather than re-typing rowValue()/displayValue() here
// (which could silently drift from the real code), this script extracts
// their literal current source text out of src/index.js at run time and
// evaluates that — so it is always testing what's actually about to be
// deployed, not a hand-maintained copy of it.
//
// Usage:
//   node scripts/check-quote-fit.mjs
//
// Data: fixtures/quote-records-specs.json holds one example row per distinct
// (model, spec-values) combination currently in the live quote_records
// table (deduplicated from the live D1 database on 2026-12-18 — all 109
// rows collapsed to 7 distinct combinations). Refresh it by re-running the
// dedup query in BASELINE.md's "Fixed: PDF generation broken..." section
// against D1 and overwriting the file; this script doesn't talk to D1
// itself, to keep it runnable with nothing but Node and pdf-lib.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { PDFDocument } from "pdf-lib";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const indexSrc = readFileSync(path.join(repoRoot, "src/index.js"), "utf8");

function extractSingleLineVar(src, name) {
  const re = new RegExp(`^var ${name} = .*;$`, "m");
  const m = src.match(re);
  if (!m) throw new Error(`Could not find single-line var ${name} in src/index.js`);
  return m[0];
}

function extractMultiLineVar(src, name) {
  const startRe = new RegExp(`var ${name} = \\[`);
  const start = src.search(startRe);
  if (start === -1) throw new Error(`Could not find var ${name} = [ in src/index.js`);
  const openIdx = src.indexOf("[", start);
  let depth = 0, i = openIdx;
  for (; i < src.length; i++) {
    if (src[i] === "[") depth++;
    else if (src[i] === "]") { depth--; if (depth === 0) { i++; break; } }
  }
  const semi = src.indexOf(";", i);
  return src.slice(start, semi + 1);
}

function extractFunction(src, name) {
  const startRe = new RegExp(`function ${name}\\(`);
  const start = src.search(startRe);
  if (start === -1) throw new Error(`Could not find function ${name} in src/index.js`);
  const braceOpen = src.indexOf("{", start);
  let depth = 0, i = braceOpen;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") { depth--; if (depth === 0) { i++; break; } }
  }
  return src.slice(start, i);
}

// Pull the literal, current source for everything rowValue()/displayValue()
// depend on, straight out of src/index.js.
const UNSURE_SRC = extractSingleLineVar(indexSrc, "UNSURE");
const PROV_SRC = extractSingleLineVar(indexSrc, "PROV");
const BROCHURE_CHASSIS_SRC = extractSingleLineVar(indexSrc, "BROCHURE_CHASSIS");
const ORDER_SRC = extractMultiLineVar(indexSrc, "ORDER");
const displayValueSrc = extractFunction(indexSrc, "displayValue");
const rowValueSrc = extractFunction(indexSrc, "rowValue");

const sandbox = new Function(`
  ${UNSURE_SRC}
  ${PROV_SRC}
  ${BROCHURE_CHASSIS_SRC}
  ${ORDER_SRC}
  ${displayValueSrc}
  ${rowValueSrc}
  return { rowValue, displayValue, ORDER };
`)();

const { rowValue, ORDER } = sandbox;

// The exact PDF layout constants from src/quote/swft-pdf.mjs (bundled in
// src/index.js) that decide whether a spec value fits its column.
const VALUE_MAX = 126.1;
const MIN_LEGIBLE_SIZE = 8.5;
const pdfText = (s) => String(s || "").replace(/[\u00a0\u202f]/g, " ").replace(/[\u2011\u2212]/g, "-");

const pdfDoc = await PDFDocument.create();
const helvetica = await pdfDoc.embedFont("Helvetica");
const fit = (s, size, max) => Math.min(size, (size * max) / Math.max(1, helvetica.widthOfTextAtSize(pdfText(s), size)));

const fixturePath = path.join(repoRoot, "fixtures/quote-records-specs.json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));

let failures = [];
let checked = 0;

for (const { exampleSourceRow, model, specs } of fixture) {
  for (const label of ORDER) {
    const raw = specs[label];
    if (raw === undefined) continue;
    const value = rowValue(model, label, raw);
    const size = fit(value, 12, VALUE_MAX);
    checked++;
    if (size < MIN_LEGIBLE_SIZE) {
      failures.push({ exampleSourceRow, model, label, raw, value, size: size.toFixed(2) });
    }
  }
}

console.log(`Checked ${checked} spec values across ${fixture.length} model/spec combinations.`);
if (failures.length) {
  console.error(`\n${failures.length} value(s) would throw "Value too long for quote" when generating a PDF:\n`);
  for (const f of failures) {
    console.error(`  ${f.model} (e.g. ${f.exampleSourceRow}) — ${f.label}:`);
    console.error(`    raw:   ${JSON.stringify(f.raw)}`);
    console.error(`    value: ${JSON.stringify(f.value)} (fits at ${f.size}pt, floor is ${MIN_LEGIBLE_SIZE}pt)`);
  }
  console.error("\nFAIL");
  process.exit(1);
} else {
  console.log("All spec values fit the quote PDF layout. PASS");
}
