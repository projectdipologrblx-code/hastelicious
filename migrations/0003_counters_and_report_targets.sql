-- Phase 1: post counters, report target checks and lookup indexes.

-- Counters are recomputed (not incremented) so they cannot drift or go negative.

CREATE INDEX idx_reactions_user ON reactions(user_id);

CREATE INDEX idx_comments_author ON comments(author_id);

CREATE TRIGGER reactions_count_insert
AFTER INSERT ON reactions
BEGIN
  UPDATE posts SET reactions_count = (SELECT COUNT(*) FROM reactions WHERE post_id = NEW.post_id)
  WHERE id = NEW.post_id;
END;

CREATE TRIGGER reactions_count_delete
AFTER DELETE ON reactions
BEGIN
  UPDATE posts SET reactions_count = (SELECT COUNT(*) FROM reactions WHERE post_id = OLD.post_id)
  WHERE id = OLD.post_id;
END;

CREATE TRIGGER reactions_count_update
AFTER UPDATE OF post_id ON reactions
BEGIN
  UPDATE posts SET reactions_count = (SELECT COUNT(*) FROM reactions WHERE post_id = NEW.post_id)
  WHERE id = NEW.post_id;
END;

CREATE TRIGGER comments_count_insert
AFTER INSERT ON comments
BEGIN
  UPDATE posts SET comments_count = (SELECT COUNT(*) FROM comments WHERE post_id = NEW.post_id AND deleted_at IS NULL)
  WHERE id = NEW.post_id;
END;

CREATE TRIGGER comments_count_delete
AFTER DELETE ON comments
BEGIN
  UPDATE posts SET comments_count = (SELECT COUNT(*) FROM comments WHERE post_id = OLD.post_id AND deleted_at IS NULL)
  WHERE id = OLD.post_id;
END;

CREATE TRIGGER comments_count_update
AFTER UPDATE OF deleted_at ON comments
BEGIN
  UPDATE posts SET comments_count = (SELECT COUNT(*) FROM comments WHERE post_id = NEW.post_id AND deleted_at IS NULL)
  WHERE id = NEW.post_id;
END;

CREATE TRIGGER reactions_count_moved
AFTER UPDATE OF post_id ON reactions
BEGIN
  UPDATE posts SET reactions_count = (SELECT COUNT(*) FROM reactions WHERE post_id = OLD.post_id)
  WHERE id = OLD.post_id;
END;

-- Backfill rows that existed before these triggers.
UPDATE posts SET
  reactions_count = (SELECT COUNT(*) FROM reactions WHERE post_id = posts.id),
  comments_count = (SELECT COUNT(*) FROM comments WHERE post_id = posts.id AND deleted_at IS NULL);

CREATE TRIGGER reports_target_exists_insert
BEFORE INSERT ON reports
WHEN (NEW.target_type = 'user' AND NOT EXISTS (SELECT 1 FROM users WHERE CAST(id AS TEXT) = NEW.target_id))
  OR (NEW.target_type = 'post' AND NOT EXISTS (SELECT 1 FROM posts WHERE id = NEW.target_id))
  OR (NEW.target_type = 'comment' AND NOT EXISTS (SELECT 1 FROM comments WHERE id = NEW.target_id))
BEGIN
  SELECT RAISE(ABORT, 'report target does not exist');
END;

CREATE TRIGGER reports_target_exists_update
BEFORE UPDATE OF target_type, target_id ON reports
WHEN (NEW.target_type = 'user' AND NOT EXISTS (SELECT 1 FROM users WHERE CAST(id AS TEXT) = NEW.target_id))
  OR (NEW.target_type = 'post' AND NOT EXISTS (SELECT 1 FROM posts WHERE id = NEW.target_id))
  OR (NEW.target_type = 'comment' AND NOT EXISTS (SELECT 1 FROM comments WHERE id = NEW.target_id))
BEGIN
  SELECT RAISE(ABORT, 'report target does not exist');
END;
