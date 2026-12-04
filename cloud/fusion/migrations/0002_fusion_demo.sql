CREATE TABLE IF NOT EXISTS fusion_demo (
 id INTEGER PRIMARY KEY CHECK(id=1),
 stage INTEGER NOT NULL CHECK(stage BETWEEN 0 AND 4),
 revision INTEGER NOT NULL CHECK(revision BETWEEN 0 AND 20),
 updated_at TEXT
);
INSERT INTO fusion_demo(id,stage,revision,updated_at) VALUES(1,0,0,NULL) ON CONFLICT(id) DO NOTHING;
