-- Only shared, non-personal sector guidance. No customer names or AI prompts persisted.
CREATE TABLE IF NOT EXISTS fusion_neural_cache(
  signature TEXT PRIMARY KEY CHECK(length(signature)=64),
  rule TEXT NOT NULL CHECK(rule IN ('metal','food','warehouse','haulage','waste','wood','wholesale','manufacture')),
  product INTEGER NOT NULL CHECK(product BETWEEN 0 AND 4),
  question INTEGER NOT NULL CHECK(question BETWEEN 0 AND 3),
  provider TEXT NOT NULL CHECK(provider='groq'),
  model TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fusion_neural_budget(
  day TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL CHECK(attempts BETWEEN 1 AND 2),
  last_attempt INTEGER NOT NULL,
  reported_input INTEGER NOT NULL DEFAULT 0 CHECK(reported_input>=0),
  reported_output INTEGER NOT NULL DEFAULT 0 CHECK(reported_output>=0),
  reports INTEGER NOT NULL DEFAULT 0 CHECK(reports BETWEEN 0 AND 2)
);
