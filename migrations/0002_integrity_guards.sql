-- Phase 1 integrity guards for gaps in 0001.

-- Previously allocated account IDs can never be inserted again.
-- AFTER INSERT: sqlite_sequence still holds the pre-statement high-water mark.
CREATE TRIGGER users_id_never_reused
AFTER INSERT ON users
WHEN NEW.id <= (SELECT seq FROM sqlite_sequence WHERE name = 'users')
BEGIN
  SELECT RAISE(ABORT, 'account identifiers are never reused');
END;

-- users_id_immutable (0001) does not fire when the ID is changed via rowid.
CREATE TRIGGER users_rowid_immutable
AFTER UPDATE ON users
WHEN NEW.id <> OLD.id
BEGIN
  SELECT RAISE(ABORT, 'account identifiers are permanent');
END;

-- A reply must belong to the same post as its parent comment.
CREATE TRIGGER comments_parent_same_post
BEFORE INSERT ON comments
WHEN NEW.parent_comment_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM comments
    WHERE id = NEW.parent_comment_id AND post_id = NEW.post_id
  )
BEGIN
  SELECT RAISE(ABORT, 'parent comment must belong to the same post');
END;

-- Comments cannot be moved or re-parented (also prevents reply cycles).
CREATE TRIGGER comments_thread_immutable
BEFORE UPDATE ON comments
WHEN NEW.post_id IS NOT OLD.post_id
  OR NEW.parent_comment_id IS NOT OLD.parent_comment_id
BEGIN
  SELECT RAISE(ABORT, 'comment thread position is permanent');
END;
