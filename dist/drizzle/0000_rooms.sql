CREATE TABLE rooms (code TEXT PRIMARY KEY, rev INTEGER NOT NULL, open INTEGER NOT NULL, updated INTEGER NOT NULL, data TEXT NOT NULL);
CREATE INDEX public_rooms ON rooms(open, updated);
