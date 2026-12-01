-- Addititive migration: playlist_collaborators table
-- Apply: mysql ... vawe < backend/playlist-collaborators-schema.sql

CREATE TABLE IF NOT EXISTS `playlist_collaborators` (
  `playlist_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `role` varchar(32) NOT NULL DEFAULT 'contributor',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`playlist_id`, `user_id`),
  KEY `collaborator_user_id` (`user_id`),
  CONSTRAINT `playlist_collaborators_playlist_ibfk` FOREIGN KEY (`playlist_id`) REFERENCES `playlists` (`id`) ON DELETE CASCADE,
  CONSTRAINT `playlist_collaborators_user_ibfk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
