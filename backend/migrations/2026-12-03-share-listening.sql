-- Follow along: lets a user hide what they're playing (on by default).
-- Safe to run any number of times: the column is only added when it is missing.
-- The API also applies this itself on startup (Services/SchemaUpgrades.cs); deploy.sh runs it too.

SET @has_col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'share_listening');
SET @sql := IF(@has_col = 0,
  'ALTER TABLE `users` ADD COLUMN `share_listening` TINYINT(1) NOT NULL DEFAULT 1',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
