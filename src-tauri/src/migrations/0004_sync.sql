-- Which characters and registered parts changed, and when. Kept by triggers, so every save is covered. A deleted item stays here, so other devices learn of it.
CREATE TABLE sync_items (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  dirty INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (kind, id)
);
CREATE TABLE sync_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- A change is always stamped later than the one it replaces, even if that came from a device whose clock runs ahead.
CREATE TRIGGER sync_items_touch AFTER UPDATE OF deleted ON sync_items BEGIN
  UPDATE sync_items SET dirty = 1, changed_at = CASE
    WHEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') > OLD.changed_at THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ELSE strftime('%Y-%m-%dT%H:%M:%fZ', OLD.changed_at, '+0.002 seconds') END
  WHERE kind = NEW.kind AND id = NEW.id;
END;

CREATE TRIGGER characters_sync_insert AFTER INSERT ON characters BEGIN
  INSERT INTO sync_items (kind, id, changed_at) VALUES ('character', NEW.id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  ON CONFLICT (kind, id) DO UPDATE SET deleted = 0;
END;
CREATE TRIGGER characters_sync_update AFTER UPDATE ON characters BEGIN
  INSERT INTO sync_items (kind, id, changed_at) VALUES ('character', NEW.id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  ON CONFLICT (kind, id) DO UPDATE SET deleted = 0;
END;
CREATE TRIGGER characters_sync_delete AFTER DELETE ON characters BEGIN
  INSERT INTO sync_items (kind, id, changed_at, deleted) VALUES ('character', OLD.id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1)
  ON CONFLICT (kind, id) DO UPDATE SET deleted = 1;
END;
CREATE TRIGGER parts_sync_insert AFTER INSERT ON parts WHEN NEW.svg IS NOT NULL BEGIN
  INSERT INTO sync_items (kind, id, changed_at) VALUES ('part', NEW.id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  ON CONFLICT (kind, id) DO UPDATE SET deleted = 0;
END;
CREATE TRIGGER parts_sync_update AFTER UPDATE ON parts WHEN NEW.svg IS NOT NULL BEGIN
  INSERT INTO sync_items (kind, id, changed_at) VALUES ('part', NEW.id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  ON CONFLICT (kind, id) DO UPDATE SET deleted = 0;
END;
CREATE TRIGGER parts_sync_delete AFTER DELETE ON parts WHEN OLD.svg IS NOT NULL BEGIN
  INSERT INTO sync_items (kind, id, changed_at, deleted) VALUES ('part', OLD.id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1)
  ON CONFLICT (kind, id) DO UPDATE SET deleted = 1;
END;

-- Everything made so far is still to be sent. The official character is on every device already, unless it was edited.
INSERT INTO sync_items (kind, id, changed_at)
  SELECT 'character', id, strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) FROM characters WHERE id <> 'sachi' OR updated_at <> created_at;
INSERT INTO sync_items (kind, id, changed_at)
  SELECT 'part', id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM parts WHERE svg IS NOT NULL;
