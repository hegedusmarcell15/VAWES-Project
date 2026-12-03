-- "What's new" popup: remembers the newest app version each user has dismissed.
-- Safe to run any number of times: the column is only added when it is missing.
-- The API also applies this itself on startup (Services/SchemaUpgrades.cs); deploy.sh runs it too.

SET @has_col := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'last_seen_version');
SET @sql := IF(@has_col = 0,
  'ALTER TABLE `users` ADD COLUMN `last_seen_version` VARCHAR(20) NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
