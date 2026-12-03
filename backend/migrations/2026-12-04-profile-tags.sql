-- Profile tags: tags given out from the admin dashboard, and a lasting play count for the "on repeat" tag.
-- Safe to run any number of times: each column is only added when it is missing, and the play count is
-- filled from the play history only in the run that adds it.
-- The API also applies this itself on startup (Services/SchemaUpgrades.cs); deploy.sh runs it too.

SET @has_given := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'given_tags');
SET @sql := IF(@has_given = 0,
  'ALTER TABLE `users` ADD COLUMN `given_tags` VARCHAR(200) NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_plays := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'play_count');
SET @sql := IF(@has_plays = 0,
  'ALTER TABLE `users` ADD COLUMN `play_count` INT NOT NULL DEFAULT 0',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql := IF(@has_plays = 0,
  'UPDATE `users` u SET u.`play_count` = (SELECT COUNT(*) FROM `recently_played` r WHERE r.`user_id` = u.`id`)',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
