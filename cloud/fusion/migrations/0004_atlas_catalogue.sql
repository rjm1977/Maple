-- Independent versioned catalogue, not CRM and not the existing live search cache.
CREATE TABLE IF NOT EXISTS atlas_catalogue_manifest (
 snapshot TEXT PRIMARY KEY CHECK(length(snapshot)=64),
 source_date TEXT NOT NULL CHECK(length(source_date)=10),
 territory_version TEXT NOT NULL,
 record_count INTEGER NOT NULL CHECK(record_count BETWEEN 1 AND 100000),
 page_count INTEGER NOT NULL CHECK(page_count BETWEEN 1 AND 10000),
 status TEXT NOT NULL DEFAULT 'staging' CHECK(status IN ('staging','ready')),
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS atlas_catalogue_page (
 snapshot TEXT NOT NULL REFERENCES atlas_catalogue_manifest(snapshot),
 district TEXT NOT NULL CHECK(length(district) BETWEEN 3 AND 5),
 page INTEGER NOT NULL CHECK(page BETWEEN 0 AND 5000),
 record_count INTEGER NOT NULL CHECK(record_count BETWEEN 1 AND 32),
 digest TEXT NOT NULL CHECK(length(digest)=64),
 payload TEXT NOT NULL CHECK(length(CAST(payload AS BLOB))<=65536 AND json_valid(payload) AND json_type(payload)='array' AND json_array_length(payload)=record_count),
 PRIMARY KEY(snapshot,district,page)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS atlas_catalogue_current (
 id INTEGER PRIMARY KEY CHECK(id=1),
 snapshot TEXT NOT NULL REFERENCES atlas_catalogue_manifest(snapshot)
);
CREATE TRIGGER IF NOT EXISTS atlas_catalogue_ready BEFORE UPDATE OF status ON atlas_catalogue_manifest
WHEN NEW.status='ready' AND (
 OLD.status!='staging' OR NEW.page_count!=(SELECT count(*) FROM atlas_catalogue_page WHERE snapshot=NEW.snapshot) OR NEW.record_count!=COALESCE((SELECT sum(record_count) FROM atlas_catalogue_page WHERE snapshot=NEW.snapshot),0)
)
BEGIN SELECT RAISE(ABORT,'Incomplete or immutable catalogue'); END;
CREATE TRIGGER IF NOT EXISTS atlas_catalogue_manifest_immutable BEFORE UPDATE ON atlas_catalogue_manifest
WHEN OLD.status='ready'
BEGIN SELECT RAISE(ABORT,'Ready catalogue immutable'); END;
CREATE TRIGGER IF NOT EXISTS atlas_catalogue_page_immutable_update BEFORE UPDATE ON atlas_catalogue_page
WHEN (SELECT status FROM atlas_catalogue_manifest WHERE snapshot=OLD.snapshot)='ready'
BEGIN SELECT RAISE(ABORT,'Ready catalogue immutable'); END;
CREATE TRIGGER IF NOT EXISTS atlas_catalogue_page_immutable_insert BEFORE INSERT ON atlas_catalogue_page
WHEN (SELECT status FROM atlas_catalogue_manifest WHERE snapshot=NEW.snapshot)='ready'
BEGIN SELECT RAISE(ABORT,'Ready catalogue immutable'); END;
CREATE TRIGGER IF NOT EXISTS atlas_catalogue_page_immutable_delete BEFORE DELETE ON atlas_catalogue_page
WHEN (SELECT status FROM atlas_catalogue_manifest WHERE snapshot=OLD.snapshot)='ready'
BEGIN SELECT RAISE(ABORT,'Ready catalogue immutable'); END;
CREATE TRIGGER IF NOT EXISTS atlas_catalogue_publish_insert BEFORE INSERT ON atlas_catalogue_current
WHEN COALESCE((SELECT status FROM atlas_catalogue_manifest WHERE snapshot=NEW.snapshot),'missing')!='ready'
BEGIN SELECT RAISE(ABORT,'Catalogue not ready'); END;
CREATE TRIGGER IF NOT EXISTS atlas_catalogue_publish_update BEFORE UPDATE ON atlas_catalogue_current
WHEN COALESCE((SELECT status FROM atlas_catalogue_manifest WHERE snapshot=NEW.snapshot),'missing')!='ready'
 OR (SELECT source_date FROM atlas_catalogue_manifest WHERE snapshot=NEW.snapshot)<(SELECT source_date FROM atlas_catalogue_manifest WHERE snapshot=OLD.snapshot)
BEGIN SELECT RAISE(ABORT,'Catalogue incomplete or older'); END;
