-- Profile tags: tags given out from the admin dashboard, and a lasting play count for the "on repeat" tag.
-- Safe to run any number of times: each column is only added when it is missing. The play count is added
-- as NULL, filled from the play history, then made NOT NULL; while it is still nullable the fill has not
-- finished, so a run that stopped part way through is picked up again by the next one.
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
  'ALTER TABLE `users` ADD COLUMN `play_count` INT NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @plays_unfilled := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'play_count' AND IS_NULLABLE = 'YES');
SET @sql := IF(@plays_unfilled = 1,
  'UPDATE `users` u SET u.`play_count` = (SELECT COUNT(*) FROM `recently_played` r WHERE r.`user_id` = u.`id`) WHERE u.`play_count` IS NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql := IF(@plays_unfilled = 1,
  'ALTER TABLE `users` MODIFY COLUMN `play_count` INT NOT NULL DEFAULT 0',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
