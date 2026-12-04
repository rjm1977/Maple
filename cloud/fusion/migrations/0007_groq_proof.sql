-- One explicit synthetic Groq smoke test per UTC day; no user content or secrets.
CREATE TABLE IF NOT EXISTS fusion_groq_proof(
  day TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK(status IN ('running','passed','failed')),
  model TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  duration_ms INTEGER CHECK(duration_ms IS NULL OR duration_ms>=0),
  input_tokens INTEGER CHECK(input_tokens IS NULL OR input_tokens>=0),
  output_tokens INTEGER CHECK(output_tokens IS NULL OR output_tokens>=0),
  total_tokens INTEGER CHECK(total_tokens IS NULL OR total_tokens>=0),
  reason TEXT
);
