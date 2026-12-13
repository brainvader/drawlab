-- Part metadata. The SVG file at svg_path holds the geometry and data-point values.
CREATE TABLE parts (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  category TEXT NOT NULL,
  part_type TEXT NOT NULL,
  side TEXT,
  difficulty INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  impressions TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  svg_path TEXT NOT NULL,
  normalized_view_box TEXT NOT NULL,
  anchor_points TEXT
);

-- A character document is stored whole as JSON in data.
CREATE TABLE characters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
