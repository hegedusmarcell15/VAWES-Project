-- Email confirmation with a 6-digit code: users.email_confirmed plus the current code's hash, expiry,
-- send time and wrong tries. Safe to run any number of times: each column is only added when it is missing.
-- email_confirmed is added as NULL, set to 1 for everyone already there (they count as confirmed), then made
-- NOT NULL DEFAULT 0; while it is still nullable the fill has not finished, so a stopped run is picked up again.
-- The API also applies this itself on startup (Services/SchemaUpgrades.cs); deploy.sh runs it too.

SET @has := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_confirmed');
SET @sql := IF(@has = 0,
  'ALTER TABLE `users` ADD COLUMN `email_confirmed` TINYINT(1) NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @unfilled := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_confirmed' AND IS_NULLABLE = 'YES');
SET @sql := IF(@unfilled = 1,
  'UPDATE `users` SET `email_confirmed` = 1 WHERE `email_confirmed` IS NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql := IF(@unfilled = 1,
  'ALTER TABLE `users` MODIFY COLUMN `email_confirmed` TINYINT(1) NOT NULL DEFAULT 0',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'confirm_code_hash');
SET @sql := IF(@has = 0,
  'ALTER TABLE `users` ADD COLUMN `confirm_code_hash` VARCHAR(64) NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'confirm_code_expires_at');
SET @sql := IF(@has = 0,
  'ALTER TABLE `users` ADD COLUMN `confirm_code_expires_at` DATETIME NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'confirm_code_sent_at');
SET @sql := IF(@has = 0,
  'ALTER TABLE `users` ADD COLUMN `confirm_code_sent_at` DATETIME NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'confirm_attempts');
SET @sql := IF(@has = 0,
  'ALTER TABLE `users` ADD COLUMN `confirm_attempts` INT NOT NULL DEFAULT 0',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'confirm_codes_sent');
SET @sql := IF(@has = 0,
  'ALTER TABLE `users` ADD COLUMN `confirm_codes_sent` INT NOT NULL DEFAULT 0',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
