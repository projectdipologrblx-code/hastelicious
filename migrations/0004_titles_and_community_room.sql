-- Community Chat titles and the single permanent room. Forward-only; no existing data is changed.
-- OWNER stays in owner_roles. MEMBER is the default and is never stored.
CREATE TABLE member_titles (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title_key TEXT NOT NULL CHECK (title_key IN ('admin', 'star_creator', 'vip', 'content_creator')),
  granted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, title_key)
);

-- Exactly one room: created only if none exists yet.
INSERT INTO chat_rooms (id, room_key)
SELECT 'community', 'community' WHERE NOT EXISTS (SELECT 1 FROM chat_rooms);
