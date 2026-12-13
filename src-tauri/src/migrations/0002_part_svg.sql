-- SVG source of parts registered in the app. NULL for bundled parts, whose SVG is the file at svg_path.
ALTER TABLE parts ADD COLUMN svg TEXT;
