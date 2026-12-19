-- STYLIQ / Project X — Migration 001: Complete Normalized MVP Schema + RLS
-- Includes Identity, isolated Age Verification, Consent, Social Graph, Content,
-- Media Assets, Engagement, Recommendations, Notifications, Safety/Moderation,
-- Compliance (DPDP/IT Rules), Cost Tracking, and Transactional Job Outbox.
-- Phase 6 creator-ledger financial tables remain intentionally excluded/locked.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 1. IDENTITY, SETTINGS, ISOLATED AGE VERIFICATION & CONSENT
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(24) UNIQUE NOT NULL CHECK (username ~ '^[a-z0-9_]{3,24}$'),
  display_name VARCHAR(50) NOT NULL,
  bio VARCHAR(220) NOT NULL DEFAULT '',
  avatar_media_id UUID,
  city VARCHAR(60),
  privacy VARCHAR(16) NOT NULL DEFAULT 'public' CHECK (privacy IN ('public', 'private')),
  role VARCHAR(24) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'support', 'admin')),
  account_status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'deleted')),
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_credentials (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  contact_normalized VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  email_verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS age_verification_state (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  status VARCHAR(24) NOT NULL DEFAULT 'unverified' CHECK (status IN ('unverified', 'pending', 'verified_18_plus', 'rejected')),
  method VARCHAR(32) NOT NULL,
  verified_at TIMESTAMPTZ,
  provider_reference TEXT
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  theme VARCHAR(16) NOT NULL DEFAULT 'dark' CHECK (theme IN ('system', 'light', 'dark')),
  language VARCHAR(8) NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi', 'gu')),
  data_saver BOOLEAN NOT NULL DEFAULT FALSE,
  reduce_motion_override BOOLEAN NOT NULL DEFAULT FALSE,
  allow_interest_signals BOOLEAN NOT NULL DEFAULT TRUE,
  default_feed_mode VARCHAR(16) NOT NULL DEFAULT 'for-you' CHECK (default_feed_mode IN ('for-you', 'following')),
  recommendations_reset_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  consent_type VARCHAR(48) NOT NULL,
  policy_version VARCHAR(24) NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_interests (
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category VARCHAR(32) NOT NULL,
  PRIMARY KEY (user_id, category)
);

-- 2. SOCIAL GRAPH
CREATE TABLE IF NOT EXISTS follows (
  follower_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  followee_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
);

CREATE TABLE IF NOT EXISTS follow_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (requester_id, target_id),
  CHECK (requester_id <> target_id)
);

CREATE TABLE IF NOT EXISTS blocks (
  blocker_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE TABLE IF NOT EXISTS mutes (
  muter_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  muted_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (muter_id, muted_id),
  CHECK (muter_id <> muted_id)
);

-- 3. CONTENT & MEDIA METADATA (No binaries stored in Postgres)
CREATE TABLE IF NOT EXISTS media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL CHECK (kind IN ('image', 'video')),
  storage_key TEXT UNIQUE NOT NULL,
  mime_type VARCHAR(64) NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  aspect_ratio NUMERIC(6,3) NOT NULL CHECK (aspect_ratio > 0),
  width INT NOT NULL DEFAULT 0,
  height INT NOT NULL DEFAULT 0,
  duration_sec INT,
  alt_text VARCHAR(300) NOT NULL DEFAULT '',
  exif_stripped BOOLEAN NOT NULL DEFAULT FALSE,
  processing_status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (processing_status IN ('pending', 'uploading', 'quarantined', 'processing', 'ready', 'failed')),
  scan_status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (scan_status IN ('pending', 'clean', 'quarantined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL CHECK (kind IN ('photo', 'carousel', 'motion')),
  caption VARCHAR(1200) NOT NULL,
  location_label VARCHAR(80),
  category VARCHAR(32) NOT NULL,
  visibility VARCHAR(16) NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'followers', 'private')),
  publication_status VARCHAR(24) NOT NULL DEFAULT 'published'
    CHECK (publication_status IN ('draft', 'uploading', 'processing', 'ready', 'published', 'failed', 'deleted')),
  moderation_status VARCHAR(24) NOT NULL DEFAULT 'approved'
    CHECK (moderation_status IN ('pending', 'approved', 'restricted', 'removed')),
  content_warning VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS post_media (
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_assets(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  PRIMARY KEY (post_id, media_id)
);

CREATE TABLE IF NOT EXISTS hashtags (
  tag VARCHAR(64) PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS post_hashtags (
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag VARCHAR(64) NOT NULL REFERENCES hashtags(tag) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag)
);

-- 4. ENGAGEMENT (Server-authoritative counters)
CREATE TABLE IF NOT EXISTS post_counters (
  post_id UUID PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  likes_count INT NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
  comments_count INT NOT NULL DEFAULT 0 CHECK (comments_count >= 0),
  saves_count INT NOT NULL DEFAULT 0 CHECK (saves_count >= 0),
  shares_count INT NOT NULL DEFAULT 0 CHECK (shares_count >= 0),
  views_count INT NOT NULL DEFAULT 0 CHECK (views_count >= 0)
);

CREATE TABLE IF NOT EXISTS likes (
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE IF NOT EXISTS comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body VARCHAR(500) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saves (
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE IF NOT EXISTS shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. RECOMMENDATIONS, NOTIFICATIONS, SAFETY & COMPLIANCE
CREATE TABLE IF NOT EXISTS rec_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  event_type VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rec_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  feedback_type VARCHAR(32) NOT NULL CHECK (feedback_type IN ('not_interested', 'hide', 'more_like_this')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  type VARCHAR(32) NOT NULL,
  post_id UUID REFERENCES posts(id) ON DELETE SET NULL,
  summary TEXT NOT NULL,
  dedupe_key VARCHAR(128) UNIQUE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  likes BOOLEAN NOT NULL DEFAULT TRUE,
  comments BOOLEAN NOT NULL DEFAULT TRUE,
  follows BOOLEAN NOT NULL DEFAULT TRUE,
  safety BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_type VARCHAR(16) NOT NULL CHECK (target_type IN ('post', 'comment', 'account')),
  target_id TEXT NOT NULL,
  reason VARCHAR(48) NOT NULL,
  details TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'queued',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS moderation_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID REFERENCES reports(id) ON DELETE SET NULL,
  assigned_moderator_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved', 'escalated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS moderation_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID REFERENCES moderation_cases(id) ON DELETE SET NULL,
  moderator_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  action_type VARCHAR(32) NOT NULL,
  reason_code VARCHAR(48) NOT NULL,
  target_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appeals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appellant_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_type VARCHAR(16) NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'submitted',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS copyright_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claimant_contact TEXT NOT NULL,
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  status VARCHAR(24) NOT NULL DEFAULT 'received',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS data_exports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'ready',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS upload_quotas (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  daily_uploads_used INT NOT NULL DEFAULT 0,
  daily_bytes_used BIGINT NOT NULL DEFAULT 0,
  window_reset_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '24 hours'
);

CREATE TABLE IF NOT EXISTS cost_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category VARCHAR(32) NOT NULL,
  quantity NUMERIC(12,4) NOT NULL,
  estimated_usd NUMERIC(12,6) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS job_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type VARCHAR(48) NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(24) NOT NULL DEFAULT 'queued',
  attempts INT NOT NULL DEFAULT 0,
  idempotency_key VARCHAR(128) UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  action VARCHAR(64) NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. PERFORMANCE INDEXES (Aligned to actual query patterns)
CREATE INDEX IF NOT EXISTS idx_profiles_username_trgm ON profiles USING gin (username gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_posts_author_created ON posts (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_feed_cursor ON posts (created_at DESC, id DESC) WHERE publication_status = 'published' AND moderation_status = 'approved';
CREATE INDEX IF NOT EXISTS idx_posts_category_created ON posts (category, created_at DESC) WHERE publication_status = 'published';
CREATE INDEX IF NOT EXISTS idx_follows_followee ON follows (followee_id);
CREATE INDEX IF NOT EXISTS idx_comments_post_created ON comments (post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications (recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports (status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_media_processing ON media_assets (processing_status) WHERE processing_status <> 'ready';

-- 7. AUTHORITATIVE VISIBILITY POLICY
CREATE OR REPLACE FUNCTION can_view(p_viewer_id UUID, p_post_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM posts p
    JOIN profiles a ON a.id = p.author_id
    WHERE p.id = p_post_id
      AND p.publication_status = 'published'
      AND p.moderation_status = 'approved'
      AND a.account_status = 'active'
      AND (
        p.author_id = p_viewer_id
        OR (
          NOT EXISTS (
            SELECT 1 FROM blocks b
            WHERE (b.blocker_id = p_viewer_id AND b.blocked_id = p.author_id)
               OR (b.blocker_id = p.author_id AND b.blocked_id = p_viewer_id)
          )
          AND p.visibility <> 'private'
          AND (
            (p.visibility = 'public' AND a.privacy = 'public')
            OR EXISTS (
              SELECT 1 FROM follows f
              WHERE f.follower_id = p_viewer_id AND f.followee_id = p.author_id
            )
          )
        )
      )
  );
$$;

-- 8. ROW-LEVEL SECURITY (Defense in Depth)
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE saves ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE age_verification_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS posts_can_view_policy ON posts;
CREATE POLICY posts_can_view_policy ON posts
  FOR SELECT
  USING (can_view(NULLIF(current_setting('app.viewer_id', true), '')::UUID, id));

DROP POLICY IF EXISTS saves_owner_only_policy ON saves;
CREATE POLICY saves_owner_only_policy ON saves
  FOR ALL
  USING (user_id = NULLIF(current_setting('app.viewer_id', true), '')::UUID);

DROP POLICY IF EXISTS notifications_owner_only_policy ON notifications;
CREATE POLICY notifications_owner_only_policy ON notifications
  FOR ALL
  USING (recipient_id = NULLIF(current_setting('app.viewer_id', true), '')::UUID);

DROP POLICY IF EXISTS age_verification_owner_policy ON age_verification_state;
CREATE POLICY age_verification_owner_policy ON age_verification_state
  FOR SELECT
  USING (user_id = NULLIF(current_setting('app.viewer_id', true), '')::UUID);
