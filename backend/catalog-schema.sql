-- Additive catalog metadata required by the API and seed command.
-- Apply once after importing vawes.sql. No existing records are removed or rewritten.
USE `vawe`;

ALTER TABLE `artists`
  ADD COLUMN `slug` varchar(160) DEFAULT NULL,
  ADD COLUMN `cover_url` varchar(500) DEFAULT NULL;

ALTER TABLE `albums`
  ADD COLUMN `slug` varchar(255) DEFAULT NULL;

ALTER TABLE `songs`
  ADD COLUMN `slug` varchar(255) DEFAULT NULL;

ALTER TABLE `songs`
  ADD COLUMN `cover_url` varchar(500) DEFAULT NULL;

ALTER TABLE `playlists`
  ADD COLUMN `slug` varchar(160) DEFAULT NULL,
  ADD COLUMN `color` varchar(32) NOT NULL DEFAULT 'violet',
  ADD COLUMN `type` varchar(32) NOT NULL DEFAULT 'vawes',
  ADD COLUMN `recent` int(11) NOT NULL DEFAULT 0,
  ADD COLUMN `tracks` int(11) NOT NULL DEFAULT 0,
  ADD COLUMN `minutes` int(11) NOT NULL DEFAULT 0,
  ADD COLUMN `cover_url` varchar(500) DEFAULT NULL,
  ADD COLUMN `is_public` tinyint(1) NOT NULL DEFAULT 0;

-- User profiles
ALTER TABLE `users`
  ADD COLUMN `avatar_url` varchar(500) DEFAULT NULL,
  ADD COLUMN `cover_url` varchar(500) DEFAULT NULL,
  ADD COLUMN `bio` varchar(500) DEFAULT NULL;

CREATE TABLE IF NOT EXISTS `follows` (
  `follower_id` int(11) NOT NULL,
  `followee_id` int(11) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`follower_id`, `followee_id`),
  KEY `followee_id` (`followee_id`),
  CONSTRAINT `follows_follower_ibfk` FOREIGN KEY (`follower_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `follows_followee_ibfk` FOREIGN KEY (`followee_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE UNIQUE INDEX `uq_artists_slug` ON `artists` (`slug`);
CREATE UNIQUE INDEX `uq_albums_slug` ON `albums` (`slug`);
CREATE UNIQUE INDEX `uq_songs_slug` ON `songs` (`slug`);
CREATE UNIQUE INDEX `uq_playlists_slug` ON `playlists` (`slug`);
