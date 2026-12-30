-- One row per character or registered part. body is NULL once it has been deleted, so other devices learn of it.
CREATE TABLE items (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  body TEXT,
  changed_at TEXT NOT NULL,
  seq INTEGER NOT NULL,
  PRIMARY KEY (kind, id)
);
CREATE UNIQUE INDEX items_seq ON items (seq);

-- Names this database, so a device can tell when it is talking to another one and must send everything again.
CREATE TABLE store (id TEXT NOT NULL);
INSERT INTO store (id) VALUES (lower(hex(randomblob(16))));
