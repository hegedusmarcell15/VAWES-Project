
using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore;

namespace Vawes.Models;

public partial class VaweContext : DbContext
{
    public VaweContext(DbContextOptions<VaweContext> options)
        : base(options)
    {
    }

    public virtual DbSet<Album> Albums { get; set; }
    public virtual DbSet<Artist> Artists { get; set; }
    public virtual DbSet<Playlist> Playlists { get; set; }
    public virtual DbSet<PlaylistSong> PlaylistSongs { get; set; }
    public virtual DbSet<Song> Songs { get; set; }
    public virtual DbSet<User> Users { get; set; }
    public virtual DbSet<PasswordResetToken> PasswordResetTokens { get; set; }
    public virtual DbSet<AdminAuditEntry> AdminAuditLog { get; set; }
    public virtual DbSet<Follow> Follows { get; set; }

    public virtual DbSet<RecentlyPlayed> RecentlyPlayed { get; set; }

    public virtual DbSet<PlaylistCollaborator> PlaylistCollaborators { get; set; }

    public virtual DbSet<PlaylistChange> PlaylistChanges { get; set; }

    public virtual DbSet<ListeningPrefs> ListeningPrefs { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Album>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PRIMARY");
            entity.ToTable("albums");
            entity.HasIndex(e => e.ArtistId, "artist_id");
            entity.HasIndex(e => e.Slug, "uq_albums_slug").IsUnique();

            entity.Property(e => e.Id).HasColumnType("int(11)").HasColumnName("id");
            entity.Property(e => e.ArtistId).HasColumnType("int(11)").HasColumnName("artist_id");
            entity.Property(e => e.CoverUrl).HasMaxLength(500).HasDefaultValueSql("'NULL'").HasColumnName("cover_url");
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("'current_timestamp()'").HasColumnType("datetime").HasColumnName("created_at");
            entity.Property(e => e.ReleaseYear).HasDefaultValueSql("'NULL'").HasColumnType("smallint(6)").HasColumnName("release_year");
            entity.Property(e => e.Slug).HasMaxLength(255).HasColumnName("slug");
            entity.Property(e => e.Title).HasMaxLength(200).HasColumnName("title");

            entity.HasOne(d => d.Artist).WithMany(p => p.Albums)
                .HasForeignKey(d => d.ArtistId)
                .HasConstraintName("albums_ibfk_1");
        });

        modelBuilder.Entity<Artist>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PRIMARY");
            entity.ToTable("artists");
            entity.HasIndex(e => e.Slug, "uq_artists_slug").IsUnique();

            entity.Property(e => e.Id).HasColumnType("int(11)").HasColumnName("id");
            entity.Property(e => e.Bio).HasDefaultValueSql("'NULL'").HasColumnType("text").HasColumnName("bio");
            entity.Property(e => e.CoverUrl).HasMaxLength(500).HasColumnName("cover_url");
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("'current_timestamp()'").HasColumnType("datetime").HasColumnName("created_at");
            entity.Property(e => e.Name).HasMaxLength(150).HasColumnName("name");
            entity.Property(e => e.Slug).HasMaxLength(160).HasColumnName("slug");
        });

        modelBuilder.Entity<Playlist>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PRIMARY");
            entity.ToTable("playlists");
            entity.HasIndex(e => e.UserId, "user_id");
            entity.HasIndex(e => e.Slug, "uq_playlists_slug").IsUnique();

            entity.Property(e => e.Id).HasColumnType("int(11)").HasColumnName("id");
            entity.Property(e => e.Name).HasMaxLength(150).HasColumnName("name");
            entity.Property(e => e.Color).HasMaxLength(32).HasDefaultValue("violet").HasColumnName("color");
            entity.Property(e => e.CoverUrl).HasMaxLength(500).HasColumnName("cover_url");
            entity.Property(e => e.IsPublic).HasColumnName("is_public");
            entity.Property(e => e.Minutes).HasColumnType("int(11)").HasColumnName("minutes");
            entity.Property(e => e.Recent).HasColumnType("int(11)").HasColumnName("recent");
            entity.Property(e => e.Slug).HasMaxLength(160).HasColumnName("slug");
            entity.Property(e => e.Tracks).HasColumnType("int(11)").HasColumnName("tracks");
            entity.Property(e => e.Type).HasMaxLength(32).HasDefaultValue("vawes").HasColumnName("type");
            entity.Property(e => e.UserId).HasColumnType("int(11)").HasColumnName("user_id");

            entity.HasOne(d => d.User).WithMany(p => p.Playlists)
                .HasForeignKey(d => d.UserId)
                .HasConstraintName("playlists_ibfk_1");

            entity.HasMany(d => d.Songs).WithMany(p => p.Playlists)
                .UsingEntity<PlaylistSong>(
                    r => r.HasOne(link => link.Song).WithMany()
                        .HasForeignKey(link => link.SongId)
                        .HasConstraintName("playlist_songs_ibfk_2"),
                    l => l.HasOne(link => link.Playlist).WithMany()
                        .HasForeignKey(link => link.PlaylistId)
                        .HasConstraintName("playlist_songs_ibfk_1"),
                    j =>
                    {
                        j.HasKey(link => new { link.PlaylistId, link.SongId }).HasName("PRIMARY");
                        j.ToTable("playlist_songs");
                        j.HasIndex(link => link.SongId, "song_id");
                        j.Property(link => link.PlaylistId).HasColumnType("int(11)").HasColumnName("playlist_id");
                        j.Property(link => link.SongId).HasColumnType("int(11)").HasColumnName("song_id");
                        j.Property(link => link.Position).HasColumnType("int(11)").HasDefaultValue(0).HasColumnName("position");
                    });
        });

        modelBuilder.Entity<Song>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PRIMARY");
            entity.ToTable("songs");
            entity.HasIndex(e => e.AlbumId, "album_id");
            entity.HasIndex(e => e.ArtistId, "artist_id");
            entity.HasIndex(e => e.Slug, "uq_songs_slug").IsUnique();

            entity.Property(e => e.Id).HasColumnType("int(11)").HasColumnName("id");
            entity.Property(e => e.AlbumId).HasDefaultValueSql("'NULL'").HasColumnType("int(11)").HasColumnName("album_id");
            entity.Property(e => e.ArtistId).HasColumnType("int(11)").HasColumnName("artist_id");
            entity.Property(e => e.DurationSec).HasColumnType("int(11)").HasColumnName("duration_sec");
            entity.Property(e => e.FilePath).HasMaxLength(500).HasColumnName("file_path");
            entity.Property(e => e.CoverUrl).HasMaxLength(500).HasColumnName("cover_url");
            entity.Property(e => e.Genre).HasMaxLength(100).HasDefaultValueSql("'NULL'").HasColumnName("genre");
            entity.Property(e => e.Slug).HasMaxLength(255).HasColumnName("slug");
            entity.Property(e => e.Title).HasMaxLength(200).HasColumnName("title");
            entity.Property(e => e.UploadedAt).HasDefaultValueSql("'current_timestamp()'").HasColumnType("datetime").HasColumnName("uploaded_at");
            entity.Property(e => e.IsAi).HasColumnName("is_ai");

            entity.HasOne(d => d.Album).WithMany(p => p.Songs)
                .HasForeignKey(d => d.AlbumId)
                .OnDelete(DeleteBehavior.SetNull)
                .HasConstraintName("songs_ibfk_2");

            entity.HasOne(d => d.Artist).WithMany(p => p.Songs)
                .HasForeignKey(d => d.ArtistId)
                .HasConstraintName("songs_ibfk_1");
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PRIMARY");
            entity.ToTable("users");
            entity.HasIndex(e => e.Email, "email").IsUnique();
            entity.HasIndex(e => e.Username, "username").IsUnique();

            entity.Property(e => e.Id).HasColumnType("int(11)").HasColumnName("id");
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("'current_timestamp()'").HasColumnType("datetime").HasColumnName("created_at");
            entity.Property(e => e.Email).HasColumnName("email");
            entity.Property(e => e.IsAdmin).HasColumnName("is_admin");
            entity.Property(e => e.IsOwner).HasColumnName("is_owner");
            entity.Property(e => e.ProfileStyle).HasMaxLength(600).HasColumnName("profile_style");
            entity.Property(e => e.GivenTags).HasMaxLength(200).HasColumnName("given_tags");
            entity.Property(e => e.PlayCount).HasColumnName("play_count");
            entity.Property(e => e.LastSeenVersion).HasMaxLength(20).HasColumnName("last_seen_version");
            entity.Property(e => e.ShareListening).HasColumnName("share_listening");
            entity.Property(e => e.EmailConfirmed).HasColumnName("email_confirmed");
            entity.Property(e => e.ConfirmCodeHash).HasMaxLength(64).HasColumnName("confirm_code_hash");
            entity.Property(e => e.ConfirmCodeExpiresAt).HasColumnType("datetime").HasColumnName("confirm_code_expires_at");
            entity.Property(e => e.ConfirmCodeSentAt).HasColumnType("datetime").HasColumnName("confirm_code_sent_at");
            entity.Property(e => e.ConfirmAttempts).HasColumnName("confirm_attempts");
            entity.Property(e => e.ConfirmCodesSent).HasColumnName("confirm_codes_sent");
            entity.Property(e => e.AvatarUrl).HasMaxLength(500).HasColumnName("avatar_url");
            entity.Property(e => e.CoverUrl).HasMaxLength(500).HasColumnName("cover_url");
            entity.Property(e => e.Bio).HasMaxLength(500).HasColumnName("bio");
            entity.Property(e => e.LastLoginAt).HasDefaultValueSql("'NULL'").HasColumnType("datetime").HasColumnName("last_login_at");
            entity.Property(e => e.PasswordHash).HasMaxLength(255).HasColumnName("password_hash");
            entity.Property(e => e.Username).HasMaxLength(50).HasColumnName("username");

            entity.HasMany(d => d.Songs).WithMany(p => p.Users)
                .UsingEntity<Dictionary<string, object>>(
                    "Favorite",
                    r => r.HasOne<Song>().WithMany()
                        .HasForeignKey("SongId")
                        .HasConstraintName("favorites_ibfk_2"),
                    l => l.HasOne<User>().WithMany()
                        .HasForeignKey("UserId")
                        .HasConstraintName("favorites_ibfk_1"),
                    j =>
                    {
                        j.HasKey("UserId", "SongId").HasName("PRIMARY");
                        j.ToTable("favorites");
                        j.HasIndex(new[] { "SongId" }, "song_id");
                        j.IndexerProperty<int>("UserId").HasColumnType("int(11)").HasColumnName("user_id");
                        j.IndexerProperty<int>("SongId").HasColumnType("int(11)").HasColumnName("song_id");
                    });
        });

        modelBuilder.Entity<PasswordResetToken>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PRIMARY");
            entity.ToTable("password_reset_tokens");

            entity.HasIndex(e => e.TokenHash, "uq_password_reset_tokens_token_hash").IsUnique();
            entity.HasIndex(e => e.UserId, "user_id");

            entity.Property(e => e.Id).HasColumnType("int(11)").HasColumnName("id");
            entity.Property(e => e.UserId).HasColumnType("int(11)").HasColumnName("user_id");
            entity.Property(e => e.TokenHash).HasMaxLength(64).HasColumnName("token_hash");
            entity.Property(e => e.ExpiresAt).HasColumnType("datetime").HasColumnName("expires_at");
            entity.Property(e => e.CreatedAt).HasColumnType("datetime").HasColumnName("created_at");

            entity.HasOne(e => e.User)
                .WithMany()
                .HasForeignKey(e => e.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<AdminAuditEntry>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PRIMARY");
            entity.ToTable("admin_audit_log");

            entity.Property(e => e.Id).HasColumnType("int(11)").HasColumnName("id");
            entity.Property(e => e.ActorEmail).HasMaxLength(255).HasColumnName("actor_email");
            entity.Property(e => e.Action).HasMaxLength(100).HasColumnName("action");
            entity.Property(e => e.Target).HasMaxLength(200).HasColumnName("target");
            entity.Property(e => e.Detail).HasMaxLength(500).HasColumnName("detail");
            entity.Property(e => e.CreatedAt).HasColumnType("datetime").HasColumnName("created_at");
        });

        modelBuilder.Entity<Follow>(entity =>
        {
            entity.HasKey(e => new { e.FollowerId, e.FolloweeId }).HasName("PRIMARY");
            entity.ToTable("follows");
            entity.HasIndex(e => e.FolloweeId, "followee_id");
            entity.Property(e => e.FollowerId).HasColumnType("int(11)").HasColumnName("follower_id");
            entity.Property(e => e.FolloweeId).HasColumnType("int(11)").HasColumnName("followee_id");
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("'current_timestamp()'").HasColumnType("datetime").HasColumnName("created_at");

            entity.HasOne<User>().WithMany().HasForeignKey(e => e.FollowerId)
                .OnDelete(DeleteBehavior.Cascade).HasConstraintName("follows_follower_ibfk");
            entity.HasOne<User>().WithMany().HasForeignKey(e => e.FolloweeId)
                .OnDelete(DeleteBehavior.Cascade).HasConstraintName("follows_followee_ibfk");
        });

        modelBuilder.Entity<RecentlyPlayed>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PRIMARY");
            entity.ToTable("recently_played");
            entity.HasIndex(e => new { e.UserId, e.PlayedAt }, "user_played_at");
            entity.HasIndex(e => e.SongId, "song_id");
            entity.Property(e => e.Id).HasColumnType("int(11)").HasColumnName("id");
            entity.Property(e => e.UserId).HasColumnType("int(11)").HasColumnName("user_id");
            entity.Property(e => e.SongId).HasColumnType("int(11)").HasColumnName("song_id");
            entity.Property(e => e.PlayedAt).HasDefaultValueSql("'current_timestamp()'").HasColumnType("datetime").HasColumnName("played_at");
            entity.Property(e => e.SecondsListened).HasColumnName("seconds_listened");
            entity.Property(e => e.IsHidden).HasColumnName("is_hidden");

            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId)
                .OnDelete(DeleteBehavior.Cascade).HasConstraintName("recently_played_user_ibfk");
            entity.HasOne(e => e.Song).WithMany().HasForeignKey(e => e.SongId)
                .OnDelete(DeleteBehavior.Cascade).HasConstraintName("recently_played_song_ibfk");
        });

        modelBuilder.Entity<PlaylistCollaborator>(entity =>
        {
            entity.HasKey(e => new { e.PlaylistId, e.UserId }).HasName("PRIMARY");
            entity.ToTable("playlist_collaborators");
            entity.HasIndex(e => e.UserId, "collaborator_user_id");
            entity.Property(e => e.PlaylistId).HasColumnType("int(11)").HasColumnName("playlist_id");
            entity.Property(e => e.UserId).HasColumnType("int(11)").HasColumnName("user_id");
            entity.Property(e => e.Role).HasMaxLength(32).HasDefaultValue("contributor").HasColumnName("role");
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("'current_timestamp()'").HasColumnType("datetime").HasColumnName("created_at");

            entity.HasOne(e => e.Playlist).WithMany().HasForeignKey(e => e.PlaylistId)
                .OnDelete(DeleteBehavior.Cascade).HasConstraintName("playlist_collaborators_playlist_ibfk");
            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId)
                .OnDelete(DeleteBehavior.Cascade).HasConstraintName("playlist_collaborators_user_ibfk");
        });

        modelBuilder.Entity<PlaylistChange>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("PRIMARY");
            entity.ToTable("playlist_changes");
            entity.HasIndex(e => e.PlaylistId, "change_playlist_id");
            entity.HasIndex(e => e.UserId, "change_user_id");
            entity.Property(e => e.Id).HasColumnType("int(11)").HasColumnName("id");
            entity.Property(e => e.PlaylistId).HasColumnType("int(11)").HasColumnName("playlist_id");
            entity.Property(e => e.UserId).HasColumnType("int(11)").HasColumnName("user_id");
            entity.Property(e => e.Action).HasMaxLength(20).HasColumnName("action");
            entity.Property(e => e.BeforeSongs).HasColumnName("before_songs");
            entity.Property(e => e.AddedSongs).HasColumnName("added_songs");
            entity.Property(e => e.RemovedSongs).HasColumnName("removed_songs");
            entity.Property(e => e.BeforeName).HasMaxLength(150).HasColumnName("before_name");
            entity.Property(e => e.AfterName).HasMaxLength(150).HasColumnName("after_name");
            entity.Property(e => e.CreatedAt).HasColumnType("datetime").HasColumnName("created_at");

            entity.HasOne(e => e.Playlist).WithMany().HasForeignKey(e => e.PlaylistId)
                .OnDelete(DeleteBehavior.Cascade).HasConstraintName("playlist_changes_playlist_ibfk");
            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId)
                .OnDelete(DeleteBehavior.SetNull).HasConstraintName("playlist_changes_user_ibfk");
        });

        modelBuilder.Entity<ListeningPrefs>(entity =>
        {
            entity.HasKey(e => e.UserId).HasName("PRIMARY");
            entity.ToTable("listening_prefs");
            entity.Property(e => e.UserId).ValueGeneratedNever().HasColumnType("int(11)").HasColumnName("user_id");
            entity.Property(e => e.Prefs).HasColumnName("prefs");
            entity.Property(e => e.UpdatedAt).HasColumnType("datetime").HasColumnName("updated_at");

            entity.HasOne(e => e.User).WithOne().HasForeignKey<ListeningPrefs>(e => e.UserId)
                .OnDelete(DeleteBehavior.Cascade).HasConstraintName("listening_prefs_user_ibfk");
        });

        OnModelCreatingPartial(modelBuilder);
    }

    partial void OnModelCreatingPartial(ModelBuilder modelBuilder);
}
