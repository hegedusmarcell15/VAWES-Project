-- Listening time per play, hidden history rows, the "made with AI" mark on songs, playlist history,
-- and listening choices per account.
-- Safe to run any number of times: each column and table is only added when it is missing.
-- The API also applies this itself on startup (Services/SchemaUpgrades.cs); deploy.sh runs it too.

SET @has_ai := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'songs' AND COLUMN_NAME = 'is_ai');
SET @sql := IF(@has_ai = 0,
  'ALTER TABLE `songs` ADD COLUMN `is_ai` TINYINT(1) NOT NULL DEFAULT 0',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- NULL means the play is from before listening time was measured.
SET @has_seconds := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recently_played' AND COLUMN_NAME = 'seconds_listened');
SET @sql := IF(@has_seconds = 0,
  'ALTER TABLE `recently_played` ADD COLUMN `seconds_listened` INT NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_hidden := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recently_played' AND COLUMN_NAME = 'is_hidden');
SET @sql := IF(@has_hidden = 0,
  'ALTER TABLE `recently_played` ADD COLUMN `is_hidden` TINYINT(1) NOT NULL DEFAULT 0',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS `playlist_changes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `playlist_id` int(11) NOT NULL,
  `user_id` int(11) DEFAULT NULL,
  `action` varchar(20) NOT NULL,
  `before_songs` mediumtext NOT NULL,
  `added_songs` mediumtext NOT NULL,
  `removed_songs` mediumtext NOT NULL,
  `before_name` varchar(150) NOT NULL,
  `after_name` varchar(150) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `change_playlist_id` (`playlist_id`),
  KEY `change_user_id` (`user_id`),
  CONSTRAINT `playlist_changes_playlist_ibfk` FOREIGN KEY (`playlist_id`) REFERENCES `playlists` (`id`) ON DELETE CASCADE,
  CONSTRAINT `playlist_changes_user_ibfk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `listening_prefs` (
  `user_id` int(11) NOT NULL,
  `prefs` mediumtext NOT NULL,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`user_id`),
  CONSTRAINT `listening_prefs_user_ibfk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
