-- Super Nature database schema (SQLite 3.35+)
-- The API uses node:sqlite/DatabaseSync, WAL and foreign keys.
-- All timestamps are ISO-8601 strings (UTC) unless stated otherwise.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Accounts / sessions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  avatar TEXT,
  color TEXT DEFAULT 'c1',
  bio TEXT NOT NULL DEFAULT '',
  role_label TEXT NOT NULL DEFAULT '读者',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','muted','banned','deleted')),
  email_verified_at TEXT,
  phone_verified_at TEXT,
  privacy_json TEXT NOT NULL DEFAULT '{}',
  settings_json TEXT NOT NULL DEFAULT '{}',
  titles_json TEXT NOT NULL DEFAULT '[]',
  followers_base INTEGER NOT NULL DEFAULT 0,
  following_base INTEGER NOT NULL DEFAULT 0,
  works_base INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL,
  last_login_at TEXT,
  last_login_ip TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_users_nickname ON users(nickname);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status, deleted_at);

CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id, expires_at);

CREATE TABLE IF NOT EXISTS login_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT REFERENCES users(id),
  account TEXT,
  success INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_records_user ON login_records(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  level INTEGER NOT NULL DEFAULT 99,
  description TEXT NOT NULL DEFAULT '',
  permissions_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  email TEXT,
  password_hash TEXT NOT NULL,
  role_id TEXT NOT NULL REFERENCES admin_roles(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT,
  last_login_ip TEXT
);
CREATE INDEX IF NOT EXISTS idx_admins_role ON admins(role_id, status);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin ON admin_sessions(admin_id, expires_at);

CREATE TABLE IF NOT EXISTS admin_login_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id TEXT REFERENCES admins(id),
  username TEXT,
  success INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_login_records_admin ON admin_login_records(admin_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Identities (real-name / pen-name / virtual authors)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS identities (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('self','virtual')),
  bio TEXT NOT NULL DEFAULT '',
  avatar TEXT,
  color TEXT DEFAULT 'c1',
  role_label TEXT,
  works_base INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  frozen_at TEXT,
  deleted_at TEXT,
  deleted_alias TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_identities_self_owner
  ON identities(owner_id) WHERE kind = 'self' AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_identities_owner ON identities(owner_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_identities_name ON identities(name);

-- ---------------------------------------------------------------------------
-- Files and search metadata
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  article_id TEXT,
  original_name TEXT,
  stored_name TEXT,
  mime TEXT,
  size INTEGER NOT NULL DEFAULT 0,
  kind TEXT,
  stored_path TEXT,
  text_content TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_files_owner ON files(owner_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS search_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  keyword TEXT NOT NULL,
  filters_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_search_logs_keyword ON search_logs(keyword, created_at DESC);

-- ---------------------------------------------------------------------------
-- Articles
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  article_no TEXT NOT NULL UNIQUE,
  zone TEXT NOT NULL CHECK (zone IN ('A','B','C','D','E')),
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  abstract TEXT NOT NULL,
  author_identity_id TEXT NOT NULL REFERENCES identities(id),
  body_json TEXT,
  body_text TEXT NOT NULL DEFAULT '',
  references_text_json TEXT NOT NULL DEFAULT '[]',
  source_url TEXT,
  source_file_id TEXT REFERENCES files(id) ON DELETE SET NULL,
  watermark INTEGER NOT NULL DEFAULT 1,
  download_allowed INTEGER NOT NULL DEFAULT 0,
  is_original INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('draft','pending','published','hidden','rejected','withdrawn','deleted')),
  quality_state TEXT NOT NULL DEFAULT 'new'
    CHECK (quality_state IN ('new','normal','featured','warning','locked')),
  featured_override INTEGER CHECK (featured_override IN (0,1) OR featured_override IS NULL),
  manual_quality_state TEXT CHECK (manual_quality_state IN ('featured','normal','warning','locked') OR manual_quality_state IS NULL),
  editor_featured INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0,
  allow_debate INTEGER NOT NULL DEFAULT 1,
  up_base INTEGER NOT NULL DEFAULT 0,
  down_base INTEGER NOT NULL DEFAULT 0,
  up_count INTEGER NOT NULL DEFAULT 0,
  down_count INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0,
  score REAL NOT NULL DEFAULT 0,
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_reviewed_at TEXT,
  last_reviewed_by TEXT,
  review_note TEXT,
  deleted_at TEXT,
  deletion_reason TEXT,
  word_count INTEGER NOT NULL DEFAULT 0,
  cover_color TEXT
);
CREATE INDEX IF NOT EXISTS idx_articles_zone_status ON articles(zone, status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_status ON articles(status, quality_state, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_author ON articles(author_identity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_score ON articles(score DESC, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_quality ON articles(quality_state, published_at DESC);

CREATE TABLE IF NOT EXISTS article_authors (
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  identity_id TEXT NOT NULL REFERENCES identities(id),
  role TEXT NOT NULL DEFAULT 'coauthor' CHECK (role IN ('primary','coauthor')),
  status TEXT NOT NULL DEFAULT 'accepted' CHECK (status IN ('invited','accepted','declined')),
  contribution TEXT,
  invited_by_user_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (article_id, identity_id)
);
CREATE INDEX IF NOT EXISTS idx_article_authors_identity ON article_authors(identity_id, status);

CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS article_tags (
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (article_id, tag_id)
);
CREATE INDEX IF NOT EXISTS idx_article_tags_tag ON article_tags(tag_id, article_id);

CREATE TABLE IF NOT EXISTS article_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  abstract TEXT NOT NULL,
  body_json TEXT,
  references_text_json TEXT NOT NULL DEFAULT '[]',
  source_url TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]',
  change_note TEXT NOT NULL DEFAULT '',
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  status_at_creation TEXT,
  UNIQUE(article_id, version_no)
);
CREATE INDEX IF NOT EXISTS idx_article_revisions_article ON article_revisions(article_id, version_no DESC);

CREATE TABLE IF NOT EXISTS article_references (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  relation TEXT NOT NULL CHECK (relation IN ('cite','debate')),
  target_article_id TEXT REFERENCES articles(id) ON DELETE SET NULL,
  target_article_no TEXT,
  target_title_snapshot TEXT,
  target_version_no INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_article_references_article ON article_references(article_id, relation);
CREATE INDEX IF NOT EXISTS idx_article_references_target ON article_references(target_article_id, relation);

CREATE TABLE IF NOT EXISTS article_reactions (
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('up','down')),
  valid INTEGER NOT NULL DEFAULT 1,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (article_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_article_reactions_article ON article_reactions(article_id, type, valid);
CREATE INDEX IF NOT EXISTS idx_article_reactions_user ON article_reactions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS read_history (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  last_viewed_at TEXT NOT NULL,
  view_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, article_id)
);
CREATE INDEX IF NOT EXISTS idx_read_history_user ON read_history(user_id, last_viewed_at DESC);

-- ---------------------------------------------------------------------------
-- Favorites / following / blocking
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS favorite_folders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, name)
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  folder_id TEXT REFERENCES favorite_folders(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, article_id)
);
CREATE INDEX IF NOT EXISTS idx_favorites_article ON favorites(article_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS follows (
  follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
);
CREATE INDEX IF NOT EXISTS idx_follows_followee ON follows(followee_id, created_at DESC);

CREATE TABLE IF NOT EXISTS blocks (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, blocked_user_id),
  CHECK (user_id <> blocked_user_id)
);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON blocks(blocked_user_id);

-- ---------------------------------------------------------------------------
-- Comments (articles and channel posts share this table)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('article','post')),
  scope_id TEXT NOT NULL,
  parent_id TEXT REFERENCES comments(id) ON DELETE CASCADE,
  author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  author_identity_id TEXT REFERENCES identities(id) ON DELETE SET NULL,
  author_name_snapshot TEXT,
  content TEXT NOT NULL,
  like_count INTEGER NOT NULL DEFAULT 0,
  dislike_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','folded','deleted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_comments_scope ON comments(scope_type, scope_id, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_author ON comments(author_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS comment_reactions (
  comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('like','dislike')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (comment_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_comment_reactions_comment ON comment_reactions(comment_id, type);

-- ---------------------------------------------------------------------------
-- Channel posts
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body_json TEXT NOT NULL DEFAULT '[]',
  excerpt TEXT NOT NULL DEFAULT '',
  author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  author_identity_id TEXT REFERENCES identities(id) ON DELETE SET NULL,
  linked_article_id TEXT REFERENCES articles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','hidden','locked','deleted')),
  pinned INTEGER NOT NULL DEFAULT 0,
  locked INTEGER NOT NULL DEFAULT 0,
  view_count INTEGER NOT NULL DEFAULT 0,
  like_count INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_article ON posts(linked_article_id);

CREATE TABLE IF NOT EXISTS post_reactions (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('like','dislike')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_post_reactions_post ON post_reactions(post_id, type);

-- ---------------------------------------------------------------------------
-- Quarterly journals
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journals (
  id TEXT PRIMARY KEY,
  issue_no TEXT NOT NULL UNIQUE,
  season TEXT NOT NULL,
  theme TEXT NOT NULL,
  en TEXT,
  intro TEXT NOT NULL DEFAULT '',
  editor_note TEXT NOT NULL DEFAULT '',
  cfp_text TEXT NOT NULL DEFAULT '',
  editor_identity_id TEXT REFERENCES identities(id),
  status TEXT NOT NULL DEFAULT 'cfp' CHECK (status IN ('cfp','editing','published','archived')),
  submission_deadline TEXT,
  expected_publish_at TEXT,
  published_at TEXT,
  submissions_base INTEGER NOT NULL DEFAULT 0,
  pages INTEGER,
  cover_colors_json TEXT NOT NULL DEFAULT '["#274136","#101a14"]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_journals_status ON journals(status, sort_order, published_at DESC);

CREATE TABLE IF NOT EXISTS journal_articles (
  journal_id TEXT NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  added_at TEXT NOT NULL,
  PRIMARY KEY (journal_id, article_id),
  UNIQUE (article_id)
);
CREATE INDEX IF NOT EXISTS idx_journal_articles_journal ON journal_articles(journal_id, position);
CREATE INDEX IF NOT EXISTS idx_journal_articles_article ON journal_articles(article_id);

CREATE TABLE IF NOT EXISTS journal_submissions (
  id TEXT PRIMARY KEY,
  journal_id TEXT NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  submitted_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','pending','accepted','rejected')),
  reviewed_by_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  review_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(journal_id, article_id)
);
CREATE INDEX IF NOT EXISTS idx_journal_submissions_journal ON journal_submissions(journal_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_journal_submissions_article ON journal_submissions(article_id, status);

CREATE TABLE IF NOT EXISTS journal_subscribers (
  journal_id TEXT NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (journal_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Notifications / announcements / direct messages
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT '系统',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  link TEXT,
  from_label TEXT,
  severity TEXT NOT NULL DEFAULT 'info',
  read_at TEXT,
  created_at TEXT NOT NULL,
  meta_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_kind ON notifications(kind, created_at DESC);

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  sender_label TEXT NOT NULL DEFAULT 'Super Nature编辑部',
  audience_json TEXT NOT NULL DEFAULT '{"type":"all"}',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','withdrawn')),
  author_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
  published_at TEXT,
  withdrawn_at TEXT,
  withdraw_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_announcements_status ON announcements(status, published_at DESC);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'dm' CHECK (kind IN ('dm','support')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversation_members (
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_conversation_members_user ON conversation_members(user_id, conversation_id);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT,
  deleted_at TEXT,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','read','reported','deleted')),
  report_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);

-- ---------------------------------------------------------------------------
-- Reports / appeals / sanctions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('article','comment','post','user','message','identity','journal')),
  target_id TEXT NOT NULL,
  target_label_snapshot TEXT,
  reporter_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reporter_label_snapshot TEXT,
  reason_code TEXT NOT NULL,
  reason_text TEXT NOT NULL DEFAULT '',
  evidence_url TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','assigned','resolved','dismissed','closed')),
  priority TEXT NOT NULL DEFAULT '中',
  assignee_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
  snapshot_json TEXT NOT NULL DEFAULT '{}',
  resolution TEXT,
  handled_by_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_target ON reports(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON reports(reporter_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS appeals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sanction_id TEXT REFERENCES sanctions(id) ON DELETE SET NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_label_snapshot TEXT,
  reason TEXT NOT NULL,
  evidence_url TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','dismissed','accepted')),
  rule_version TEXT,
  resolution TEXT,
  handled_by_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_appeals_status ON appeals(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_appeals_user ON appeals(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS sanctions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('mute','ban','freeze_identity','warn')),
  scope TEXT,
  target_id TEXT,
  reason TEXT NOT NULL,
  start_at TEXT NOT NULL,
  end_at TEXT,
  permanent INTEGER NOT NULL DEFAULT 0,
  hide_history INTEGER NOT NULL DEFAULT 0,
  issued_by_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','revoked')),
  revoked_at TEXT,
  revoked_by_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sanctions_user ON sanctions(user_id, status, created_at DESC);

-- ---------------------------------------------------------------------------
-- Admin audit / scoring / notifications templates
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_type TEXT NOT NULL DEFAULT 'admin',
  actor_id TEXT,
  actor_name TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  target_label TEXT,
  before_json TEXT,
  after_json TEXT,
  basis TEXT,
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON audit_logs(target_type, target_id, created_at DESC);

CREATE TABLE IF NOT EXISTS rule_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  version TEXT NOT NULL UNIQUE,
  k REAL NOT NULL DEFAULT 12.5,
  c REAL NOT NULL DEFAULT 15,
  featured_threshold REAL NOT NULL DEFAULT 8,
  warning_threshold REAL NOT NULL DEFAULT -5,
  lock_threshold REAL NOT NULL DEFAULT -8,
  min_votes INTEGER NOT NULL DEFAULT 5,
  edit_window_hours INTEGER NOT NULL DEFAULT 72,
  author_votes_count INTEGER NOT NULL DEFAULT 0,
  change_note TEXT NOT NULL DEFAULT '',
  change_reason TEXT NOT NULL DEFAULT '',
  created_by_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
  effective_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quality_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('normal','featured','warning','locked','unlocked')),
  previous_state TEXT,
  new_state TEXT NOT NULL,
  score REAL NOT NULL,
  votes INTEGER NOT NULL,
  rule_version_id INTEGER REFERENCES rule_versions(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  meta_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_quality_events_article ON quality_events(article_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notification_templates (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  title_template TEXT NOT NULL,
  body_template TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  variables_json TEXT NOT NULL DEFAULT '[]',
  updated_by_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notification_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Foreign key indexes for parent relations that SQLite does not create automatically.
CREATE INDEX IF NOT EXISTS idx_articles_author_identity ON articles(author_identity_id);
CREATE INDEX IF NOT EXISTS idx_comments_scope_parent ON comments(scope_type, scope_id, parent_id);
CREATE INDEX IF NOT EXISTS idx_reports_assignee ON reports(assignee_admin_id, status);
CREATE INDEX IF NOT EXISTS idx_appeals_assignee ON appeals(handled_by_admin_id, status);
CREATE INDEX IF NOT EXISTS idx_quality_events_created ON quality_events(created_at DESC);

CREATE TABLE IF NOT EXISTS email_verification_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purpose TEXT NOT NULL CHECK (purpose IN ('register','verify_email','reset_password')),
  email TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  attempts INTEGER NOT NULL DEFAULT 0,
  ip TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  invalidated_at TEXT
  );
CREATE INDEX IF NOT EXISTS idx_email_codes_email ON email_verification_codes(purpose, email, id DESC);
CREATE INDEX IF NOT EXISTS idx_email_codes_user ON email_verification_codes(user_id, purpose, id DESC);
CREATE INDEX IF NOT EXISTS idx_email_codes_ip ON email_verification_codes(ip, created_at);