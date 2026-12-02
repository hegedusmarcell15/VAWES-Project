-- Profile customization (v2): per-user style + owner flag.
-- MySQL 8.x has no ALTER TABLE ADD COLUMN IF NOT EXISTS; run once (guarded externally).
ALTER TABLE `users`
  ADD COLUMN `is_owner` TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN `profile_style` VARCHAR(600) NULL;
