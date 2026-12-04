-- Shared provider lease across router, Neural and explicit diagnostic; fixed two rows.
CREATE TABLE IF NOT EXISTS fusion_ai_guard(
 provider TEXT PRIMARY KEY CHECK(provider IN ('groq','workers-ai')),
 lease TEXT NOT NULL,
 next_allowed INTEGER NOT NULL CHECK(next_allowed>=0)
) WITHOUT ROWID;
