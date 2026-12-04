-- Single-owner private workspace; trial credentials never authorize customer records.
CREATE TABLE IF NOT EXISTS fusion_workspace_auth(
 id INTEGER PRIMARY KEY CHECK(id=1),
 window_start INTEGER NOT NULL,
 attempts INTEGER NOT NULL CHECK(attempts BETWEEN 0 AND 5)
);
CREATE TABLE IF NOT EXISTS fusion_workspace_session(
 id INTEGER PRIMARY KEY CHECK(id=1),
 token_hash TEXT NOT NULL CHECK(length(token_hash)=64),
 credential_version TEXT NOT NULL CHECK(length(credential_version)=64),
 expires_at INTEGER NOT NULL
);
