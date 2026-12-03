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
    private static readonly (string Table, string Column, string Ddl)[] Columns =
    [
        ("users", "is_owner", "ALTER TABLE `users` ADD COLUMN `is_owner` TINYINT(1) NOT NULL DEFAULT 0"),
        ("users", "profile_style", "ALTER TABLE `users` ADD COLUMN `profile_style` VARCHAR(600) NULL"),
        ("users", "last_seen_version", "ALTER TABLE `users` ADD COLUMN `last_seen_version` VARCHAR(20) NULL"),
        ("users", "share_listening", "ALTER TABLE `users` ADD COLUMN `share_listening` TINYINT(1) NOT NULL DEFAULT 1"),
    ];

    public static async Task EnsureAsync(VaweContext context, ILogger logger, CancellationToken cancellationToken = default)
    {
        // Tests run on the in-memory provider, which has no schema to upgrade.
        if (!context.Database.IsRelational()) return;

        try
        {
            var connection = context.Database.GetDbConnection();
            if (connection.State != ConnectionState.Open) await connection.OpenAsync(cancellationToken);

            foreach (var (table, column, ddl) in Columns)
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
            }
        }
        catch (Exception exception)
        {
            // Keep the API up (songs, playlists still work) but make the cause obvious in the logs.
            logger.LogError(exception,
                "Schema upgrade failed. Sign-in and profiles need users.is_owner, users.profile_style and " +
                "users.last_seen_version and users.share_listening; apply the SQL files in backend/migrations manually.");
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
