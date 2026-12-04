-- Isolated record-storage lab, NOT a live migration. Existing fusion_state untouched.
PRAGMA foreign_keys=ON;
CREATE TABLE crm_records(
 collection TEXT NOT NULL CHECK(collection IN ('companies','sites','contacts','equipment','opportunities','activities','tasks')),
 id TEXT NOT NULL CHECK(length(id)>0),
 company_id TEXT,
 site_id TEXT,
 opportunity_id TEXT,
 company_kind TEXT GENERATED ALWAYS AS ('companies') STORED,
 site_kind TEXT GENERATED ALWAYS AS ('sites') STORED,
 opportunity_kind TEXT GENERATED ALWAYS AS ('opportunities') STORED,
 payload TEXT NOT NULL CHECK(json_valid(payload) AND json_type(payload)='object' AND json_extract(payload,'$.id')=id),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 PRIMARY KEY(collection,id),
 UNIQUE(collection,id,company_id),
 CHECK(collection!='companies' OR company_id IS NULL),
 CHECK(collection NOT IN ('sites','contacts','equipment','opportunities') OR company_id IS NOT NULL),
 CHECK(site_id IS NULL OR company_id IS NOT NULL),
 CHECK(opportunity_id IS NULL OR (company_id IS NOT NULL AND collection IN ('tasks','activities'))),
 CHECK(coalesce(json_extract(payload,'$.companyId'),'')=coalesce(company_id,'')),
 CHECK(coalesce(json_extract(payload,'$.siteId'),'')=coalesce(site_id,'')),
 CHECK(coalesce(json_extract(payload,'$.opportunityId'),'')=coalesce(opportunity_id,'')),
 FOREIGN KEY(company_kind,company_id) REFERENCES crm_records(collection,id) DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(site_kind,site_id,company_id) REFERENCES crm_records(collection,id,company_id) DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(opportunity_kind,opportunity_id,company_id) REFERENCES crm_records(collection,id,company_id) DEFERRABLE INITIALLY DEFERRED
) WITHOUT ROWID;
CREATE INDEX crm_by_company ON crm_records(company_id,collection,id);
CREATE INDEX crm_by_site ON crm_records(site_id,collection,id);
CREATE INDEX crm_by_opportunity ON crm_records(opportunity_id,collection,id);
CREATE UNIQUE INDEX crm_legal_identity ON crm_records(json_extract(payload,'$.companiesHouseNumber'))
 WHERE collection='companies' AND coalesce(json_extract(payload,'$.companiesHouseNumber'),'')!='';
CREATE UNIQUE INDEX crm_primary_contact ON crm_records(company_id)
 WHERE collection='contacts' AND json_extract(payload,'$.isPrimary')=1;
CREATE TABLE crm_metadata(id INTEGER PRIMARY KEY CHECK(id=1),schema_version INTEGER NOT NULL,settings TEXT NOT NULL CHECK(json_valid(settings)));
