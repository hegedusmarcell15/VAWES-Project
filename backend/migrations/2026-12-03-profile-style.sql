-- Profile customization: per-user style JSON + owner flag on `users`.
-- Safe to run any number of times: each column is only added when it is missing.
-- Applied automatically by backend/deploy.sh.

SET @has_owner := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'is_owner');
SET @sql := IF(@has_owner = 0,
  'ALTER TABLE `users` ADD COLUMN `is_owner` TINYINT(1) NOT NULL DEFAULT 0',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_style := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'profile_style');
SET @sql := IF(@has_style = 0,
  'ALTER TABLE `users` ADD COLUMN `profile_style` VARCHAR(600) NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Make yourself the owner (owner-only frames, accessories and the animated tag):
-- UPDATE `users` SET `is_owner` = 1 WHERE `email` = 'you@example.com';
