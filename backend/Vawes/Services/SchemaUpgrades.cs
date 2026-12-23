using System.Data;
using Microsoft.EntityFrameworkCore;
using Vawes.Models;

namespace Vawes.Services;

/// <summary>
/// Small, additive schema fixes the API applies to itself on startup, so the
/// database is never behind the code no matter how the container is started
/// (deploy.sh, plain `docker compose up --build`, or Docker Desktop).
/// Each step only runs when its column or table is missing, so it is safe on every boot.
/// </summary>
public static class SchemaUpgrades
{
    // A column with a Fill is added as NULL, filled where it is still NULL, then made NOT NULL by Finish.
    // Until Finish has run the column stays nullable, so a restart part way through picks the fill up again.
    private static readonly (string Table, string Column, string Ddl, string? Fill, string? Finish)[] Columns =
    [
        ("users", "is_owner", "ALTER TABLE `users` ADD COLUMN `is_owner` TINYINT(1) NOT NULL DEFAULT 0", null, null),
        ("users", "profile_style", "ALTER TABLE `users` ADD COLUMN `profile_style` VARCHAR(600) NULL", null, null),
        ("users", "last_seen_version", "ALTER TABLE `users` ADD COLUMN `last_seen_version` VARCHAR(20) NULL", null, null),
        ("users", "share_listening", "ALTER TABLE `users` ADD COLUMN `share_listening` TINYINT(1) NOT NULL DEFAULT 1", null, null),
        ("users", "given_tags", "ALTER TABLE `users` ADD COLUMN `given_tags` VARCHAR(200) NULL", null, null),
        ("users", "play_count", "ALTER TABLE `users` ADD COLUMN `play_count` INT NULL",
            "UPDATE `users` u SET u.`play_count` = (SELECT COUNT(*) FROM `recently_played` r WHERE r.`user_id` = u.`id`) " +
            "WHERE u.`play_count` IS NULL",
            "ALTER TABLE `users` MODIFY COLUMN `play_count` INT NOT NULL DEFAULT 0"),
        // Everyone who signed up before email confirmation existed counts as confirmed.
        ("users", "email_confirmed", "ALTER TABLE `users` ADD COLUMN `email_confirmed` TINYINT(1) NULL",
            "UPDATE `users` SET `email_confirmed` = 1 WHERE `email_confirmed` IS NULL",
            "ALTER TABLE `users` MODIFY COLUMN `email_confirmed` TINYINT(1) NOT NULL DEFAULT 0"),
        ("users", "confirm_code_hash", "ALTER TABLE `users` ADD COLUMN `confirm_code_hash` VARCHAR(64) NULL", null, null),
        ("users", "confirm_code_expires_at", "ALTER TABLE `users` ADD COLUMN `confirm_code_expires_at` DATETIME NULL", null, null),
        ("users", "confirm_code_sent_at", "ALTER TABLE `users` ADD COLUMN `confirm_code_sent_at` DATETIME NULL", null, null),
        ("users", "confirm_attempts", "ALTER TABLE `users` ADD COLUMN `confirm_attempts` INT NOT NULL DEFAULT 0", null, null),
        ("users", "confirm_codes_sent", "ALTER TABLE `users` ADD COLUMN `confirm_codes_sent` INT NOT NULL DEFAULT 0", null, null),
        ("songs", "is_ai", "ALTER TABLE `songs` ADD COLUMN `is_ai` TINYINT(1) NOT NULL DEFAULT 0", null, null),
        ("recently_played", "seconds_listened", "ALTER TABLE `recently_played` ADD COLUMN `seconds_listened` INT NULL", null, null),
        ("recently_played", "is_hidden", "ALTER TABLE `recently_played` ADD COLUMN `is_hidden` TINYINT(1) NOT NULL DEFAULT 0", null, null),
    ];

    private static readonly string[] Tables =
    [
        """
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        """,
        """
        CREATE TABLE IF NOT EXISTS `listening_prefs` (
          `user_id` int(11) NOT NULL,
          `prefs` mediumtext NOT NULL,
          `updated_at` datetime NOT NULL DEFAULT current_timestamp(),
          PRIMARY KEY (`user_id`),
          CONSTRAINT `listening_prefs_user_ibfk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        """,
    ];

    public static async Task EnsureAsync(VaweContext context, ILogger logger, CancellationToken cancellationToken = default)
    {
        // Tests run on the in-memory provider, which has no schema to upgrade.
        if (!context.Database.IsRelational()) return;

        try
        {
            var connection = context.Database.GetDbConnection();
            if (connection.State != ConnectionState.Open) await connection.OpenAsync(cancellationToken);

            foreach (var (table, column, ddl, fill, finish) in Columns)
            {
                await using var check = connection.CreateCommand();
                check.CommandText =
                    "SELECT IS_NULLABLE FROM information_schema.COLUMNS " +
                    "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = @table AND COLUMN_NAME = @column";
                AddParameter(check, "@table", table);
                AddParameter(check, "@column", column);
                var nullable = await check.ExecuteScalarAsync(cancellationToken) as string;

                if (nullable is null)
                {
                    await RunAsync(connection, ddl, cancellationToken);
                    logger.LogInformation("Schema upgrade: added {Table}.{Column}.", table, column);
                    nullable = "YES";
                }

                // A still-nullable column with a fill means its fill has not finished yet.
                if (fill is null || finish is null || nullable != "YES") continue;
                await RunAsync(connection, fill, cancellationToken);
                await RunAsync(connection, finish, cancellationToken);
                logger.LogInformation("Schema upgrade: filled {Table}.{Column}.", table, column);
            }

            foreach (var ddl in Tables) await RunAsync(connection, ddl, cancellationToken);
        }
        catch (Exception exception)
        {
            // Keep the API up (songs, playlists still work) but make the cause obvious in the logs.
            logger.LogError(exception,
                "Schema upgrade failed. Sign-in and profiles need users.is_owner, users.profile_style and " +
                "users.last_seen_version, users.share_listening, users.given_tags, users.play_count and the email confirmation columns; " +
                "songs need songs.is_ai, the history needs recently_played.seconds_listened and recently_played.is_hidden, " +
                "and playlists need the playlist_changes table; " +
                "apply the SQL files in backend/migrations manually.");
        }
    }

    private static async Task RunAsync(System.Data.Common.DbConnection connection, string sql, CancellationToken cancellationToken)
    {
        await using var command = connection.CreateCommand();
        command.CommandText = sql;
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private static void AddParameter(System.Data.Common.DbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        command.Parameters.Add(parameter);
    }
}
