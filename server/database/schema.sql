-- Super Nature MySQL schema (MySQL 5.7+ / 8.0+)
-- Generated from the legacy SQLite schema; application code uses utf8mb4.
-- All legacy timestamp columns keep ISO-8601 UTC strings for compatibility.

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version` BIGINT PRIMARY KEY,
  `applied_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  `key` VARCHAR(64) PRIMARY KEY,
  `value` LONGTEXT NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(64) PRIMARY KEY,
  `handle` VARCHAR(191) NOT NULL UNIQUE,
  `nickname` VARCHAR(100) NOT NULL UNIQUE,
  `email` VARCHAR(191) UNIQUE,
  `phone` VARCHAR(64) UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `avatar` VARCHAR(1000),
  `color` VARCHAR(32) DEFAULT 'c1',
  `bio` VARCHAR(4096) NOT NULL DEFAULT '',
  `role_label` VARCHAR(80) NOT NULL DEFAULT '读者',
  `status` VARCHAR(32) NOT NULL DEFAULT 'active',
  `email_verified_at` VARCHAR(32),
  `phone_verified_at` VARCHAR(32),
  `privacy_json` LONGTEXT NOT NULL,
  `settings_json` LONGTEXT NOT NULL,
  `titles_json` LONGTEXT NOT NULL,
  `followers_base` BIGINT NOT NULL DEFAULT 0,
  `following_base` BIGINT NOT NULL DEFAULT 0,
  `works_base` BIGINT NOT NULL DEFAULT 0,
  `joined_at` VARCHAR(32) NOT NULL,
  `last_login_at` VARCHAR(32),
  `last_login_ip` LONGTEXT,
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  `deleted_at` VARCHAR(32)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_sessions` (
  `token_hash` VARCHAR(128) PRIMARY KEY,
  `user_id` VARCHAR(64) NOT NULL,
  `expires_at` VARCHAR(32) NOT NULL,
  `ip` VARCHAR(64),
  `user_agent` VARCHAR(1000),
  `created_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `login_records` (
  `id` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `user_id` VARCHAR(64),
  `account` LONGTEXT,
  `success` BIGINT NOT NULL DEFAULT 0,
  `reason` VARCHAR(2000),
  `ip` VARCHAR(64),
  `user_agent` VARCHAR(1000),
  `created_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_roles` (
  `id` VARCHAR(64) PRIMARY KEY,
  `name` VARCHAR(255) NOT NULL UNIQUE,
  `level` BIGINT NOT NULL DEFAULT 99,
  `description` LONGTEXT NOT NULL,
  `permissions_json` LONGTEXT NOT NULL,
  `created_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admins` (
  `id` VARCHAR(64) PRIMARY KEY,
  `user_id` VARCHAR(64),
  `username` VARCHAR(191) NOT NULL UNIQUE,
  `display_name` VARCHAR(191) NOT NULL,
  `email` VARCHAR(191),
  `password_hash` VARCHAR(255) NOT NULL,
  `role_id` VARCHAR(64) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'active',
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  `last_login_at` VARCHAR(32),
  `last_login_ip` LONGTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_sessions` (
  `token_hash` VARCHAR(128) PRIMARY KEY,
  `admin_id` VARCHAR(64) NOT NULL,
  `expires_at` VARCHAR(32) NOT NULL,
  `ip` VARCHAR(64),
  `user_agent` VARCHAR(1000),
  `created_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_login_records` (
  `id` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `admin_id` VARCHAR(64),
  `username` VARCHAR(191),
  `success` BIGINT NOT NULL DEFAULT 0,
  `reason` VARCHAR(2000),
  `ip` VARCHAR(64),
  `user_agent` VARCHAR(1000),
  `created_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `identities` (
  `id` VARCHAR(64) PRIMARY KEY,
  `owner_id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `kind` VARCHAR(32) NOT NULL,
  `bio` VARCHAR(4096) NOT NULL DEFAULT '',
  `avatar` VARCHAR(1000),
  `color` VARCHAR(32) DEFAULT 'c1',
  `role_label` VARCHAR(80),
  `works_base` BIGINT NOT NULL DEFAULT 0,
  `joined_at` VARCHAR(32) NOT NULL,
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  `frozen_at` VARCHAR(32),
  `deleted_at` VARCHAR(32),
  `deleted_alias` LONGTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `files` (
  `id` VARCHAR(64) PRIMARY KEY,
  `owner_user_id` VARCHAR(64),
  `article_id` VARCHAR(64),
  `original_name` VARCHAR(255),
  `stored_name` VARCHAR(255),
  `mime` VARCHAR(191),
  `size` BIGINT NOT NULL DEFAULT 0,
  `kind` VARCHAR(32),
  `stored_path` VARCHAR(600),
  `text_content` LONGTEXT,
  `created_at` VARCHAR(32) NOT NULL,
  `deleted_at` VARCHAR(32)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `search_logs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `user_id` VARCHAR(64),
  `keyword` VARCHAR(191) NOT NULL,
  `filters_json` LONGTEXT NOT NULL,
  `created_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `articles` (
  `id` VARCHAR(64) PRIMARY KEY,
  `article_no` VARCHAR(64) NOT NULL UNIQUE,
  `zone` VARCHAR(8) NOT NULL,
  `title` VARCHAR(500) NOT NULL,
  `subtitle` VARCHAR(500) NOT NULL DEFAULT '',
  `abstract` LONGTEXT NOT NULL,
  `author_identity_id` VARCHAR(64) NOT NULL,
  `body_json` LONGTEXT,
  `body_text` LONGTEXT NOT NULL,
  `references_text_json` LONGTEXT NOT NULL,
  `source_url` VARCHAR(1000),
  `source_file_id` VARCHAR(64),
  `watermark` BIGINT NOT NULL DEFAULT 1,
  `download_allowed` BIGINT NOT NULL DEFAULT 0,
  `is_original` BIGINT NOT NULL DEFAULT 1,
  `status` VARCHAR(32) NOT NULL DEFAULT 'pending',
  `quality_state` VARCHAR(191) NOT NULL DEFAULT 'new',
  `featured_override` BIGINT,
  `manual_quality_state` LONGTEXT,
  `editor_featured` BIGINT NOT NULL DEFAULT 0,
  `pinned` BIGINT NOT NULL DEFAULT 0,
  `allow_debate` BIGINT NOT NULL DEFAULT 1,
  `up_base` BIGINT NOT NULL DEFAULT 0,
  `down_base` BIGINT NOT NULL DEFAULT 0,
  `up_count` BIGINT NOT NULL DEFAULT 0,
  `down_count` BIGINT NOT NULL DEFAULT 0,
  `views` BIGINT NOT NULL DEFAULT 0,
  `comment_count` BIGINT NOT NULL DEFAULT 0,
  `score` DOUBLE NOT NULL DEFAULT 0,
  `published_at` VARCHAR(32),
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  `last_reviewed_at` VARCHAR(32),
  `last_reviewed_by` LONGTEXT,
  `review_note` LONGTEXT,
  `deleted_at` VARCHAR(32),
  `deletion_reason` VARCHAR(1000),
  `word_count` BIGINT NOT NULL DEFAULT 0,
  `cover_color` LONGTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `article_authors` (
  `article_id` VARCHAR(64) NOT NULL,
  `identity_id` VARCHAR(64) NOT NULL,
  `role` LONGTEXT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'accepted',
  `contribution` LONGTEXT,
  `invited_by_user_id` VARCHAR(64),
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  PRIMARY KEY (article_id, identity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tags` (
  `id` VARCHAR(64) PRIMARY KEY,
  `name` VARCHAR(255) NOT NULL UNIQUE,
  `created_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `article_tags` (
  `article_id` VARCHAR(64) NOT NULL,
  `tag_id` VARCHAR(64) NOT NULL,
  `position` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (article_id, tag_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `article_revisions` (
  `id` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `article_id` VARCHAR(64) NOT NULL,
  `version_no` BIGINT NOT NULL,
  `title` VARCHAR(500) NOT NULL,
  `subtitle` VARCHAR(500) NOT NULL DEFAULT '',
  `abstract` LONGTEXT NOT NULL,
  `body_json` LONGTEXT,
  `references_text_json` LONGTEXT NOT NULL,
  `source_url` VARCHAR(1000),
  `tags_json` LONGTEXT NOT NULL,
  `change_note` VARCHAR(1000) NOT NULL DEFAULT '',
  `created_by_user_id` VARCHAR(64),
  `created_at` VARCHAR(32) NOT NULL,
  `status_at_creation` VARCHAR(32),
  UNIQUE(article_id, version_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `article_references` (
  `id` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `article_id` VARCHAR(64) NOT NULL,
  `relation` VARCHAR(16) NOT NULL,
  `target_article_id` VARCHAR(64),
  `target_article_no` VARCHAR(64),
  `target_title_snapshot` VARCHAR(500),
  `target_version_no` BIGINT,
  `created_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `article_reactions` (
  `article_id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `type` VARCHAR(32) NOT NULL,
  `valid` BIGINT NOT NULL DEFAULT 1,
  `ip` VARCHAR(64),
  `user_agent` VARCHAR(1000),
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  PRIMARY KEY (article_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `read_history` (
  `user_id` VARCHAR(64) NOT NULL,
  `article_id` VARCHAR(64) NOT NULL,
  `last_viewed_at` VARCHAR(32) NOT NULL,
  `view_count` BIGINT NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, article_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `favorite_folders` (
  `id` VARCHAR(64) PRIMARY KEY,
  `user_id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `sort_order` BIGINT NOT NULL DEFAULT 0,
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  UNIQUE(user_id, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `favorites` (
  `user_id` VARCHAR(64) NOT NULL,
  `article_id` VARCHAR(64) NOT NULL,
  `folder_id` VARCHAR(64),
  `created_at` VARCHAR(32) NOT NULL,
  PRIMARY KEY (user_id, article_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `follows` (
  `follower_id` VARCHAR(64) NOT NULL,
  `followee_id` VARCHAR(64) NOT NULL,
  `created_at` VARCHAR(32) NOT NULL,
  PRIMARY KEY (follower_id, followee_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `blocks` (
  `user_id` VARCHAR(64) NOT NULL,
  `blocked_user_id` VARCHAR(64) NOT NULL,
  `created_at` VARCHAR(32) NOT NULL,
  PRIMARY KEY (user_id, blocked_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `comments` (
  `id` VARCHAR(64) PRIMARY KEY,
  `scope_type` VARCHAR(32) NOT NULL,
  `scope_id` VARCHAR(64) NOT NULL,
  `parent_id` VARCHAR(64),
  `author_user_id` VARCHAR(64),
  `author_identity_id` VARCHAR(64),
  `author_name_snapshot` VARCHAR(191),
  `content` LONGTEXT NOT NULL,
  `like_count` BIGINT NOT NULL DEFAULT 0,
  `dislike_count` BIGINT NOT NULL DEFAULT 0,
  `status` VARCHAR(32) NOT NULL DEFAULT 'visible',
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  `deleted_at` VARCHAR(32)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `comment_reactions` (
  `comment_id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `type` VARCHAR(32) NOT NULL,
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  PRIMARY KEY (comment_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `posts` (
  `id` VARCHAR(64) PRIMARY KEY,
  `title` VARCHAR(500) NOT NULL,
  `body_json` LONGTEXT NOT NULL,
  `excerpt` LONGTEXT NOT NULL,
  `author_user_id` VARCHAR(64),
  `author_identity_id` VARCHAR(64),
  `linked_article_id` VARCHAR(64),
  `status` VARCHAR(32) NOT NULL DEFAULT 'published',
  `pinned` BIGINT NOT NULL DEFAULT 0,
  `locked` BIGINT NOT NULL DEFAULT 0,
  `view_count` BIGINT NOT NULL DEFAULT 0,
  `like_count` BIGINT NOT NULL DEFAULT 0,
  `comment_count` BIGINT NOT NULL DEFAULT 0,
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  `deleted_at` VARCHAR(32)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `post_reactions` (
  `post_id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `type` VARCHAR(32) NOT NULL,
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  PRIMARY KEY (post_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `journals` (
  `id` VARCHAR(64) PRIMARY KEY,
  `issue_no` VARCHAR(64) NOT NULL UNIQUE,
  `season` VARCHAR(120) NOT NULL,
  `theme` VARCHAR(255) NOT NULL,
  `en` VARCHAR(255),
  `intro` LONGTEXT NOT NULL,
  `editor_note` LONGTEXT NOT NULL,
  `cfp_text` LONGTEXT NOT NULL,
  `editor_identity_id` VARCHAR(64),
  `status` VARCHAR(32) NOT NULL DEFAULT 'cfp',
  `submission_deadline` VARCHAR(32),
  `expected_publish_at` VARCHAR(32),
  `published_at` VARCHAR(32),
  `submissions_base` BIGINT NOT NULL DEFAULT 0,
  `pages` BIGINT,
  `cover_colors_json` VARCHAR(128) NOT NULL DEFAULT '["#274136","#101a14"]',
  `sort_order` BIGINT NOT NULL DEFAULT 0,
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  `deleted_at` VARCHAR(32)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `journal_articles` (
  `journal_id` VARCHAR(64) NOT NULL,
  `article_id` VARCHAR(64) NOT NULL,
  `position` BIGINT NOT NULL DEFAULT 0,
  `added_at` VARCHAR(32) NOT NULL,
  PRIMARY KEY (journal_id, article_id),
  UNIQUE (article_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `journal_submissions` (
  `id` VARCHAR(64) PRIMARY KEY,
  `journal_id` VARCHAR(64) NOT NULL,
  `article_id` VARCHAR(64) NOT NULL,
  `submitted_by_user_id` VARCHAR(64),
  `note` LONGTEXT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'submitted',
  `reviewed_by_admin_id` VARCHAR(64),
  `reviewed_at` VARCHAR(32),
  `review_reason` LONGTEXT,
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  UNIQUE(journal_id, article_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `journal_subscribers` (
  `journal_id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `created_at` VARCHAR(32) NOT NULL,
  PRIMARY KEY (journal_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` VARCHAR(64) PRIMARY KEY,
  `user_id` VARCHAR(64),
  `kind` VARCHAR(32) NOT NULL DEFAULT '系统',
  `title` VARCHAR(500) NOT NULL,
  `body` LONGTEXT NOT NULL,
  `link` LONGTEXT,
  `from_label` LONGTEXT,
  `severity` LONGTEXT NOT NULL,
  `read_at` VARCHAR(32),
  `created_at` VARCHAR(32) NOT NULL,
  `meta_json` LONGTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `announcements` (
  `id` VARCHAR(64) PRIMARY KEY,
  `title` VARCHAR(500) NOT NULL,
  `body` LONGTEXT NOT NULL,
  `sender_label` LONGTEXT NOT NULL,
  `audience_json` LONGTEXT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'draft',
  `author_admin_id` VARCHAR(64),
  `published_at` VARCHAR(32),
  `withdrawn_at` VARCHAR(32),
  `withdraw_reason` LONGTEXT,
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `conversations` (
  `id` VARCHAR(64) PRIMARY KEY,
  `kind` VARCHAR(32) NOT NULL DEFAULT 'dm',
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `conversation_members` (
  `conversation_id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `last_read_at` VARCHAR(32),
  `created_at` VARCHAR(32) NOT NULL,
  PRIMARY KEY (conversation_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `messages` (
  `id` VARCHAR(64) PRIMARY KEY,
  `conversation_id` VARCHAR(64) NOT NULL,
  `sender_id` VARCHAR(64),
  `body` LONGTEXT NOT NULL,
  `created_at` VARCHAR(32) NOT NULL,
  `read_at` VARCHAR(32),
  `deleted_at` VARCHAR(32),
  `status` VARCHAR(32) NOT NULL DEFAULT 'sent',
  `report_count` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reports` (
  `id` VARCHAR(64) PRIMARY KEY,
  `target_type` VARCHAR(32) NOT NULL,
  `target_id` VARCHAR(64) NOT NULL,
  `target_label_snapshot` VARCHAR(500),
  `reporter_user_id` VARCHAR(64),
  `reporter_label_snapshot` VARCHAR(191),
  `reason_code` VARCHAR(80) NOT NULL,
  `reason_text` VARCHAR(2000) NOT NULL DEFAULT '',
  `evidence_url` VARCHAR(1000),
  `status` VARCHAR(32) NOT NULL DEFAULT 'open',
  `priority` VARCHAR(16) NOT NULL DEFAULT '中',
  `assignee_admin_id` VARCHAR(64),
  `snapshot_json` LONGTEXT NOT NULL,
  `resolution` VARCHAR(2000),
  `handled_by_admin_id` VARCHAR(64),
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  `resolved_at` VARCHAR(32)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `appeals` (
  `id` VARCHAR(64) PRIMARY KEY,
  `user_id` VARCHAR(64) NOT NULL,
  `sanction_id` VARCHAR(64),
  `target_type` VARCHAR(32) NOT NULL,
  `target_id` VARCHAR(64) NOT NULL,
  `target_label_snapshot` VARCHAR(500),
  `reason` VARCHAR(2000) NOT NULL,
  `evidence_url` VARCHAR(1000),
  `status` VARCHAR(32) NOT NULL DEFAULT 'open',
  `rule_version` LONGTEXT,
  `resolution` VARCHAR(2000),
  `handled_by_admin_id` VARCHAR(64),
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL,
  `resolved_at` VARCHAR(32)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sanctions` (
  `id` VARCHAR(64) PRIMARY KEY,
  `user_id` VARCHAR(64) NOT NULL,
  `type` VARCHAR(32) NOT NULL,
  `scope` VARCHAR(32),
  `target_id` VARCHAR(64),
  `reason` VARCHAR(2000) NOT NULL,
  `start_at` VARCHAR(32) NOT NULL,
  `end_at` VARCHAR(32),
  `permanent` BIGINT NOT NULL DEFAULT 0,
  `hide_history` BIGINT NOT NULL DEFAULT 0,
  `issued_by_admin_id` VARCHAR(64),
  `status` VARCHAR(32) NOT NULL DEFAULT 'active',
  `revoked_at` VARCHAR(32),
  `revoked_by_admin_id` VARCHAR(64),
  `created_at` VARCHAR(32) NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `actor_type` LONGTEXT NOT NULL,
  `actor_id` VARCHAR(64),
  `actor_name` LONGTEXT,
  `actor_role` LONGTEXT,
  `action` LONGTEXT NOT NULL,
  `target_type` VARCHAR(32),
  `target_id` VARCHAR(64),
  `target_label` LONGTEXT,
  `before_json` LONGTEXT,
  `after_json` LONGTEXT,
  `basis` VARCHAR(2000),
  `ip` VARCHAR(64),
  `created_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `rule_versions` (
  `id` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `version` VARCHAR(191) NOT NULL UNIQUE,
  `k` DOUBLE NOT NULL DEFAULT 12.5,
  `c` DOUBLE NOT NULL DEFAULT 15,
  `featured_threshold` DOUBLE NOT NULL DEFAULT 8,
  `warning_threshold` DOUBLE NOT NULL DEFAULT -5,
  `lock_threshold` DOUBLE NOT NULL DEFAULT -8,
  `min_votes` BIGINT NOT NULL DEFAULT 5,
  `edit_window_hours` BIGINT NOT NULL DEFAULT 72,
  `author_votes_count` BIGINT NOT NULL DEFAULT 0,
  `change_note` VARCHAR(1000) NOT NULL DEFAULT '',
  `change_reason` VARCHAR(2000) NOT NULL DEFAULT '',
  `created_by_admin_id` VARCHAR(64),
  `effective_at` VARCHAR(32) NOT NULL,
  `created_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quality_events` (
  `id` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `article_id` VARCHAR(64) NOT NULL,
  `event_type` LONGTEXT NOT NULL,
  `previous_state` LONGTEXT,
  `new_state` LONGTEXT NOT NULL,
  `score` DOUBLE NOT NULL,
  `votes` BIGINT NOT NULL,
  `rule_version_id` BIGINT,
  `created_at` VARCHAR(32) NOT NULL,
  `meta_json` LONGTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_templates` (
  `id` VARCHAR(64) PRIMARY KEY,
  `event_key` VARCHAR(64) NOT NULL UNIQUE,
  `name` VARCHAR(255) NOT NULL,
  `title_template` LONGTEXT NOT NULL,
  `body_template` LONGTEXT NOT NULL,
  `enabled` BIGINT NOT NULL DEFAULT 1,
  `variables_json` LONGTEXT NOT NULL,
  `updated_by_admin_id` VARCHAR(64),
  `updated_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_settings` (
  `key` VARCHAR(64) PRIMARY KEY,
  `value` LONGTEXT NOT NULL,
  `updated_at` VARCHAR(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `email_verification_codes` (
  `id` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `purpose` VARCHAR(191) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(64),
  `code_hash` VARCHAR(191) NOT NULL,
  `payload_json` LONGTEXT NOT NULL,
  `attempts` BIGINT NOT NULL DEFAULT 0,
  `ip` VARCHAR(64),
  `created_at` VARCHAR(32) NOT NULL,
  `expires_at` VARCHAR(32) NOT NULL,
  `consumed_at` VARCHAR(32),
  `invalidated_at` VARCHAR(32)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `upload_sessions` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `user_id` VARCHAR(64) NOT NULL,
  `original_name` VARCHAR(255) NOT NULL,
  `mime` VARCHAR(191) NOT NULL,
  `size` BIGINT NOT NULL,
  `chunk_size` INT NOT NULL,
  `total_chunks` INT NOT NULL,
  `received_chunks` INT NOT NULL DEFAULT 0,
  `created_at` VARCHAR(32) NOT NULL,
  `expires_at` VARCHAR(32) NOT NULL,
  KEY `idx_upload_sessions_user` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX `idx_users_nickname` ON `users` (`nickname`);
CREATE INDEX `idx_users_email` ON `users` (`email`);
CREATE INDEX `idx_users_phone` ON `users` (`phone`);
CREATE INDEX `idx_users_status` ON `users` (`status`, `deleted_at`);
CREATE INDEX `idx_user_sessions_user` ON `user_sessions` (`user_id`, `expires_at`);
CREATE INDEX `idx_login_records_user` ON `login_records` (`user_id`, `created_at`);
CREATE INDEX `idx_admins_role` ON `admins` (`role_id`, `status`);
CREATE INDEX `idx_admin_sessions_admin` ON `admin_sessions` (`admin_id`, `expires_at`);
CREATE INDEX `idx_admin_login_records_admin` ON `admin_login_records` (`admin_id`, `created_at`);
CREATE INDEX `idx_identities_owner` ON `identities` (`owner_id`, `deleted_at`);
CREATE INDEX `idx_identities_name` ON `identities` (`name`);
CREATE INDEX `idx_files_owner` ON `files` (`owner_user_id`, `created_at`);
CREATE INDEX `idx_search_logs_keyword` ON `search_logs` (`keyword`, `created_at`);
CREATE INDEX `idx_articles_zone_status` ON `articles` (`zone`, `status`, `published_at`);
CREATE INDEX `idx_articles_status` ON `articles` (`status`, `quality_state`, `published_at`);
CREATE INDEX `idx_articles_author` ON `articles` (`author_identity_id`, `created_at`);
CREATE INDEX `idx_articles_score` ON `articles` (`score`, `published_at`);
CREATE INDEX `idx_articles_published` ON `articles` (`published_at`);
CREATE INDEX `idx_articles_quality` ON `articles` (`quality_state`, `published_at`);
CREATE INDEX `idx_article_authors_identity` ON `article_authors` (`identity_id`, `status`);
CREATE INDEX `idx_article_tags_tag` ON `article_tags` (`tag_id`, `article_id`);
CREATE INDEX `idx_article_revisions_article` ON `article_revisions` (`article_id`, `version_no`);
CREATE INDEX `idx_article_references_article` ON `article_references` (`article_id`, `relation`);
CREATE INDEX `idx_article_references_target` ON `article_references` (`target_article_id`, `relation`);
CREATE INDEX `idx_article_reactions_article` ON `article_reactions` (`article_id`, `type`, `valid`);
CREATE INDEX `idx_article_reactions_user` ON `article_reactions` (`user_id`, `created_at`);
CREATE INDEX `idx_read_history_user` ON `read_history` (`user_id`, `last_viewed_at`);
CREATE INDEX `idx_favorites_article` ON `favorites` (`article_id`, `created_at`);
CREATE INDEX `idx_favorites_user` ON `favorites` (`user_id`, `created_at`);
CREATE INDEX `idx_follows_followee` ON `follows` (`followee_id`, `created_at`);
CREATE INDEX `idx_blocks_blocked` ON `blocks` (`blocked_user_id`);
CREATE INDEX `idx_comments_scope` ON `comments` (`scope_type`, `scope_id`, `created_at`);
CREATE INDEX `idx_comments_parent` ON `comments` (`parent_id`, `created_at`);
CREATE INDEX `idx_comments_author` ON `comments` (`author_user_id`, `created_at`);
CREATE INDEX `idx_comment_reactions_comment` ON `comment_reactions` (`comment_id`, `type`);
CREATE INDEX `idx_posts_status` ON `posts` (`status`, `created_at`);
CREATE INDEX `idx_posts_author` ON `posts` (`author_user_id`, `created_at`);
CREATE INDEX `idx_posts_article` ON `posts` (`linked_article_id`);
CREATE INDEX `idx_post_reactions_post` ON `post_reactions` (`post_id`, `type`);
CREATE INDEX `idx_journals_status` ON `journals` (`status`, `sort_order`, `published_at`);
CREATE INDEX `idx_journal_articles_journal` ON `journal_articles` (`journal_id`, `position`);
CREATE INDEX `idx_journal_articles_article` ON `journal_articles` (`article_id`);
CREATE INDEX `idx_journal_submissions_journal` ON `journal_submissions` (`journal_id`, `status`, `created_at`);
CREATE INDEX `idx_journal_submissions_article` ON `journal_submissions` (`article_id`, `status`);
CREATE INDEX `idx_notifications_user` ON `notifications` (`user_id`, `read_at`, `created_at`);
CREATE INDEX `idx_notifications_kind` ON `notifications` (`kind`, `created_at`);
CREATE INDEX `idx_announcements_status` ON `announcements` (`status`, `published_at`);
CREATE INDEX `idx_conversation_members_user` ON `conversation_members` (`user_id`, `conversation_id`);
CREATE INDEX `idx_messages_conversation` ON `messages` (`conversation_id`, `created_at`);
CREATE INDEX `idx_reports_status` ON `reports` (`status`, `created_at`);
CREATE INDEX `idx_reports_target` ON `reports` (`target_type`, `target_id`);
CREATE INDEX `idx_reports_reporter` ON `reports` (`reporter_user_id`, `created_at`);
CREATE INDEX `idx_appeals_status` ON `appeals` (`status`, `created_at`);
CREATE INDEX `idx_appeals_user` ON `appeals` (`user_id`, `created_at`);
CREATE INDEX `idx_sanctions_user` ON `sanctions` (`user_id`, `status`, `created_at`);
CREATE INDEX `idx_audit_logs_created` ON `audit_logs` (`created_at`);
CREATE INDEX `idx_audit_logs_actor` ON `audit_logs` (`actor_id`, `created_at`);
CREATE INDEX `idx_audit_logs_target` ON `audit_logs` (`target_type`, `target_id`, `created_at`);
CREATE INDEX `idx_quality_events_article` ON `quality_events` (`article_id`, `created_at`);
CREATE INDEX `idx_articles_author_identity` ON `articles` (`author_identity_id`);
CREATE INDEX `idx_comments_scope_parent` ON `comments` (`scope_type`, `scope_id`, `parent_id`);
CREATE INDEX `idx_reports_assignee` ON `reports` (`assignee_admin_id`, `status`);
CREATE INDEX `idx_appeals_assignee` ON `appeals` (`handled_by_admin_id`, `status`);
CREATE INDEX `idx_quality_events_created` ON `quality_events` (`created_at`);
CREATE INDEX `idx_email_codes_email` ON `email_verification_codes` (`purpose`, `email`, `id`);
CREATE INDEX `idx_email_codes_user` ON `email_verification_codes` (`user_id`, `purpose`, `id`);
CREATE INDEX `idx_email_codes_ip` ON `email_verification_codes` (`ip`, `created_at`);
CREATE INDEX `idx_articles_title_zone` ON `articles` (`zone`, `status`, `quality_state`);
CREATE INDEX `idx_files_article` ON `files` (`article_id`);
CREATE INDEX `idx_notifications_user_created` ON `notifications` (`user_id`, `created_at`);
CREATE INDEX `idx_articles_zone_quality` ON `articles` (`zone`, `quality_state`);

SET FOREIGN_KEY_CHECKS = 1;
