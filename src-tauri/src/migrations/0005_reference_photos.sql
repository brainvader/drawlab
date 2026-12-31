-- A photo to look at while making a character, kept on this device only: never synced or exported.
CREATE TABLE reference_photos (
  character_id TEXT PRIMARY KEY,
  image TEXT NOT NULL,
  placement TEXT NOT NULL
);
CREATE TRIGGER characters_photo_delete AFTER DELETE ON characters BEGIN
  DELETE FROM reference_photos WHERE character_id = OLD.id;
END;
