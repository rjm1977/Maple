-- Single-user private research decisions, separate from immutable public source data.
CREATE TABLE IF NOT EXISTS atlas_field_memory(
 company_number TEXT PRIMARY KEY CHECK(length(company_number)=8),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 180),
 district TEXT NOT NULL CHECK(length(district) BETWEEN 3 AND 5),
 sic_codes TEXT NOT NULL CHECK(json_valid(sic_codes) AND json_type(sic_codes)='array'),
 source_date TEXT NOT NULL,
 snapshot TEXT NOT NULL REFERENCES atlas_catalogue_manifest(snapshot),
 decision TEXT NOT NULL CHECK(decision IN ('saved','skipped','open')),
 revision INTEGER NOT NULL CHECK(revision>=1),
 updated_at TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS atlas_field_memory_decision ON atlas_field_memory(decision,updated_at DESC);
