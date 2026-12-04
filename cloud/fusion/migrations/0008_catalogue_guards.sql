-- Ready state is attainable only by completing the existing staging transition.
CREATE TRIGGER IF NOT EXISTS atlas_catalogue_manifest_insert_staging
BEFORE INSERT ON atlas_catalogue_manifest
WHEN NEW.status!='staging'
BEGIN SELECT RAISE(ABORT,'Catalogue must begin in staging'); END;

-- Explicit one-shot recovery record, not an automatic downgrade.
-- Only privileged maintenance can approve it; application routes never write this table.
CREATE TABLE IF NOT EXISTS atlas_catalogue_rollback(
 id INTEGER PRIMARY KEY CHECK(id=1),
 from_snapshot TEXT NOT NULL REFERENCES atlas_catalogue_manifest(snapshot),
 to_snapshot TEXT NOT NULL REFERENCES atlas_catalogue_manifest(snapshot),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 12 AND 240),
 approved_at TEXT NOT NULL,
 CHECK(from_snapshot!=to_snapshot)
);
CREATE TABLE IF NOT EXISTS atlas_catalogue_rollback_history(
 id INTEGER PRIMARY KEY,
 from_snapshot TEXT NOT NULL,
 to_snapshot TEXT NOT NULL,
 reason TEXT NOT NULL,
 approved_at TEXT NOT NULL,
 applied_at TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS atlas_catalogue_rollback_validate
BEFORE INSERT ON atlas_catalogue_rollback
WHEN NOT EXISTS(SELECT 1 FROM atlas_catalogue_current c WHERE c.id=1 AND c.snapshot=NEW.from_snapshot)
 OR NOT EXISTS(SELECT 1 FROM atlas_catalogue_manifest m WHERE m.snapshot=NEW.to_snapshot AND m.status='ready')
BEGIN SELECT RAISE(ABORT,'Rollback source or target not verified'); END;
DROP TRIGGER IF EXISTS atlas_catalogue_publish_update;
CREATE TRIGGER atlas_catalogue_publish_update BEFORE UPDATE ON atlas_catalogue_current
WHEN COALESCE((SELECT status FROM atlas_catalogue_manifest WHERE snapshot=NEW.snapshot),'missing')!='ready'
 OR ((SELECT source_date FROM atlas_catalogue_manifest WHERE snapshot=NEW.snapshot)<(SELECT source_date FROM atlas_catalogue_manifest WHERE snapshot=OLD.snapshot)
 AND NOT EXISTS(SELECT 1 FROM atlas_catalogue_rollback r WHERE r.id=1 AND r.from_snapshot=OLD.snapshot AND r.to_snapshot=NEW.snapshot))
BEGIN SELECT RAISE(ABORT,'Catalogue incomplete or rollback not approved'); END;
CREATE TRIGGER IF NOT EXISTS atlas_catalogue_rollback_consume
AFTER UPDATE OF snapshot ON atlas_catalogue_current
WHEN EXISTS(SELECT 1 FROM atlas_catalogue_rollback r WHERE r.id=1 AND r.from_snapshot=OLD.snapshot AND r.to_snapshot=NEW.snapshot)
BEGIN
 INSERT INTO atlas_catalogue_rollback_history(from_snapshot,to_snapshot,reason,approved_at,applied_at)
 SELECT from_snapshot,to_snapshot,reason,approved_at,strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM atlas_catalogue_rollback WHERE id=1;
 DELETE FROM atlas_catalogue_rollback WHERE id=1;
END;
