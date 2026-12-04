-- Apply to a NEW D1 database only. No production data is seeded.
CREATE TABLE IF NOT EXISTS fusion_state (
 id INTEGER PRIMARY KEY CHECK(id=1),
 revision TEXT NOT NULL,
 payload TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fusion_ai_usage (
 day TEXT NOT NULL,
 provider TEXT NOT NULL CHECK(provider IN ('groq','workers-ai')),
 units INTEGER NOT NULL CHECK(units>=0),
 PRIMARY KEY(day,provider)
);
CREATE TABLE IF NOT EXISTS fusion_jobs (
 id TEXT PRIMARY KEY,
 postcode TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('queued','running','done','failed')),
 checkpoint TEXT,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS fusion_jobs_state ON fusion_jobs(state,updated_at);
