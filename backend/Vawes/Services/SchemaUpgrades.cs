using System.Data;
using Microsoft.EntityFrameworkCore;
using Vawes.Models;

namespace Vawes.Services;

/// <summary>
/// Small, additive schema fixes the API applies to itself on startup, so the
/// database is never behind the code no matter how the container is started
/// (deploy.sh, plain `docker compose up --build`, or Docker Desktop).
/// Each step only runs when its column is missing, so it is safe on every boot.
/// </summary>
public static class SchemaUpgrades
{
    // Fill (optional) runs once, right after its column is added, and never again.
    private static readonly (string Table, string Column, string Ddl, string? Fill)[] Columns =
    [
        ("users", "is_owner", "ALTER TABLE `users` ADD COLUMN `is_owner` TINYINT(1) NOT NULL DEFAULT 0", null),
        ("users", "profile_style", "ALTER TABLE `users` ADD COLUMN `profile_style` VARCHAR(600) NULL", null),
        ("users", "last_seen_version", "ALTER TABLE `users` ADD COLUMN `last_seen_version` VARCHAR(20) NULL", null),
        ("users", "share_listening", "ALTER TABLE `users` ADD COLUMN `share_listening` TINYINT(1) NOT NULL DEFAULT 1", null),
        ("users", "given_tags", "ALTER TABLE `users` ADD COLUMN `given_tags` VARCHAR(200) NULL", null),
        ("users", "play_count", "ALTER TABLE `users` ADD COLUMN `play_count` INT NOT NULL DEFAULT 0",
            "UPDATE `users` u SET u.`play_count` = (SELECT COUNT(*) FROM `recently_played` r WHERE r.`user_id` = u.`id`)"),
    ];

    public static async Task EnsureAsync(VaweContext context, ILogger logger, CancellationToken cancellationToken = default)
    {
        // Tests run on the in-memory provider, which has no schema to upgrade.
        if (!context.Database.IsRelational()) return;

        try
        {
            var connection = context.Database.GetDbConnection();
            if (connection.State != ConnectionState.Open) await connection.OpenAsync(cancellationToken);

            foreach (var (table, column, ddl, fill) in Columns)
            {
                await using var check = connection.CreateCommand();
                check.CommandText =
                    "SELECT COUNT(*) FROM information_schema.COLUMNS " +
                    "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = @table AND COLUMN_NAME = @column";
                AddParameter(check, "@table", table);
                AddParameter(check, "@column", column);
                var exists = Convert.ToInt64(await check.ExecuteScalarAsync(cancellationToken)) > 0;
                if (exists) continue;

                await using var alter = connection.CreateCommand();
                alter.CommandText = ddl;
                await alter.ExecuteNonQueryAsync(cancellationToken);
                logger.LogInformation("Schema upgrade: added {Table}.{Column}.", table, column);

                if (fill is null) continue;
                await using var backfill = connection.CreateCommand();
                backfill.CommandText = fill;
                await backfill.ExecuteNonQueryAsync(cancellationToken);
                logger.LogInformation("Schema upgrade: filled {Table}.{Column}.", table, column);
            }
        }
        catch (Exception exception)
        {
            // Keep the API up (songs, playlists still work) but make the cause obvious in the logs.
            logger.LogError(exception,
                "Schema upgrade failed. Sign-in and profiles need users.is_owner, users.profile_style and " +
                "users.last_seen_version, users.share_listening, users.given_tags and users.play_count; " +
                "apply the SQL files in backend/migrations manually.");
        }
    }

    private static void AddParameter(System.Data.Common.DbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        command.Parameters.Add(parameter);
    }
}
