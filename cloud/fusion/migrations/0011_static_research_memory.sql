-- Private, explicitly chosen research decisions only. Not a public catalogue mirror.
CREATE TABLE IF NOT EXISTS atlas_static_memory(
 company_number TEXT PRIMARY KEY CHECK(length(company_number)=8),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 180),
 district TEXT NOT NULL CHECK(length(district) BETWEEN 3 AND 5),
 sic_codes TEXT NOT NULL CHECK(json_valid(sic_codes) AND json_type(sic_codes)='array'),
 source_date TEXT NOT NULL,
 snapshot TEXT NOT NULL CHECK(length(snapshot)=64),
 decision TEXT NOT NULL CHECK(decision IN ('saved','skipped','open')),
 revision INTEGER NOT NULL CHECK(revision>=1),
 updated_at TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS atlas_static_memory_decision ON atlas_static_memory(decision,updated_at DESC);
