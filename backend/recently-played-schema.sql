-- Addititive migration: recently_played table
-- Apply: mysql ... vawe < backend/recently-played-schema.sql

CREATE TABLE IF NOT EXISTS `recently_played` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(11) NOT NULL,
  `song_id` int(11) NOT NULL,
  `played_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `user_played_at` (`user_id`,`played_at`),
  KEY `song_id` (`song_id`),
  CONSTRAINT `recently_played_user_ibfk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `recently_played_song_ibfk` FOREIGN KEY (`song_id`) REFERENCES `songs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
