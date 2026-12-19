-- Project X — PostgreSQL / Supabase Schema & Row-Level Security (RLS)
-- Implements Blueprint Section 2 & 3 rules:
-- 1. Single authoritative can_view(viewer_id, post_id) function
-- 2. Server-only counter mutations
-- 3. Phase 6 creator-ledger tables disabled/locked until legal & tax approvals

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. IDENTITY & PROFILES
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(24) UNIQUE NOT NULL CHECK (username ~ '^[a-z0-9_]{3,24}$'),
  display_name VARCHAR(50) NOT NULL,
  bio VARCHAR(220) NOT NULL DEFAULT '',
  avatar_url TEXT,
  city VARCHAR(60),
  privacy VARCHAR(16) NOT NULL DEFAULT 'public' CHECK (privacy IN ('public', 'private')),
  account_status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'deleted')),
  age_verification_status VARCHAR(24) NOT NULL DEFAULT 'unverified' CHECK (age_verification_status IN ('unverified', 'pending', 'verified_18_plus', 'rejected')),
  dpdp_consent_accepted_at TIMESTAMPTZ,
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  UNIQUE (requester_id, target_id)
);

CREATE TABLE IF NOT EXISTS blocks (
  blocker_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS mutes (
  muter_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  muted_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (muter_id, muted_id)
);

-- 3. CONTENT & MEDIA
CREATE TABLE IF NOT EXISTS posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL CHECK (kind IN ('photo', 'carousel', 'motion')),
  caption VARCHAR(1200) NOT NULL,
  location_label VARCHAR(80),
  category VARCHAR(32) NOT NULL,
  visibility VARCHAR(16) NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'followers', 'private')),
  content_warning VARCHAR(120),
  moderation_status VARCHAR(24) NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('pending', 'approved', 'restricted', 'removed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL CHECK (kind IN ('image', 'video')),
  storage_key TEXT NOT NULL,
  aspect_ratio NUMERIC(6,3) NOT NULL,
  width INT NOT NULL,
  height INT NOT NULL,
  alt_text VARCHAR(300) NOT NULL DEFAULT '',
  duration_sec INT,
  exif_stripped BOOLEAN NOT NULL DEFAULT FALSE,
  scan_status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (scan_status IN ('pending', 'clean', 'quarantined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  likes_count INT NOT NULL DEFAULT 0,
  comments_count INT NOT NULL DEFAULT 0,
  saves_count INT NOT NULL DEFAULT 0,
  shares_count INT NOT NULL DEFAULT 0,
  views_count INT NOT NULL DEFAULT 0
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

-- 5. TRUST, SAFETY & COMPLIANCE (DPDP + IT Rules)
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_type VARCHAR(16) NOT NULL CHECK (target_type IN ('post', 'account')),
  target_id UUID NOT NULL,
  reason VARCHAR(48) NOT NULL,
  details TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'queued',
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

CREATE TABLE IF NOT EXISTS deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'queued',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS data_exports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  action VARCHAR(64) NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. SINGLE AUTHORITATIVE VISIBILITY FUNCTION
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

-- NOTE: Authoritative version-controlled migrations live in:
--   server/src/database/migrations/001_initial_schema.sql
--   server/src/database/migrations/002_rls_and_safety_fixes.sql
-- Apply them via `npx tsx server/src/database/migrate.ts` when DATABASE_URL is configured.
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE saves ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS posts_can_view_policy ON posts;
CREATE POLICY posts_can_view_policy ON posts
  FOR SELECT
  USING (can_view(NULLIF(current_setting('app.viewer_id', true), '')::UUID, id));

DROP POLICY IF EXISTS saves_owner_only_policy ON saves;
CREATE POLICY saves_owner_only_policy ON saves
  FOR ALL
  USING (user_id = NULLIF(current_setting('app.viewer_id', true), '')::UUID);
