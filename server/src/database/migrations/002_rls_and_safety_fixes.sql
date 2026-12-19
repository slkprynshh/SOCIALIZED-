-- STYLIQ — Migration 002: Safe Media Defaults, Non-Recursive can_view, & Comprehensive RLS
-- Fixes:
-- 1. Media assets default to pending / un-stripped until a verified worker finishes scanning.
-- 2. Eliminates potential RLS recursion by splitting post attribute checks out of can_view()
--    so the posts RLS policy never re-queries the posts table.
-- 3. Adds complete defense-in-depth RLS across user, social-graph, engagement, and safety tables.

-- 1. SAFE MEDIA PROCESSING DEFAULTS
ALTER TABLE media_assets ALTER COLUMN exif_stripped SET DEFAULT FALSE;
ALTER TABLE media_assets ALTER COLUMN scan_status SET DEFAULT 'pending';
ALTER TABLE media_assets ALTER COLUMN processing_status SET DEFAULT 'pending';

-- 2. OPTIONAL SUPABASE AUTH LINKAGE COLUMN
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE;

-- 3. NON-RECURSIVE VISIBILITY HELPER (queries profiles, blocks, follows only — never posts)
CREATE OR REPLACE FUNCTION can_view_post_attrs(
  p_viewer_id UUID,
  p_author_id UUID,
  p_visibility VARCHAR,
  p_publication_status VARCHAR,
  p_moderation_status VARCHAR
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM profiles a
    WHERE a.id = p_author_id
      AND a.account_status = 'active'
      AND p_publication_status = 'published'
      AND p_moderation_status = 'approved'
      AND (
        p_author_id = p_viewer_id
        OR (
          NOT EXISTS (
            SELECT 1 FROM blocks b
            WHERE (b.blocker_id = p_viewer_id AND b.blocked_id = p_author_id)
               OR (b.blocker_id = p_author_id AND b.blocked_id = p_viewer_id)
          )
          AND p_visibility <> 'private'
          AND (
            (p_visibility = 'public' AND a.privacy = 'public')
            OR EXISTS (
              SELECT 1 FROM follows f
              WHERE f.follower_id = p_viewer_id AND f.followee_id = p_author_id
            )
          )
        )
      )
  );
$$;

-- Keep legacy can_view(viewer, post_id) consistent using the non-recursive helper
CREATE OR REPLACE FUNCTION can_view(p_viewer_id UUID, p_post_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (
      SELECT can_view_post_attrs(p_viewer_id, p.author_id, p.visibility, p.publication_status, p.moderation_status)
      FROM posts p
      WHERE p.id = p_post_id
    ),
    FALSE
  );
$$;

-- Helper for extracting active viewer id from app.viewer_id or Supabase auth.uid()
CREATE OR REPLACE FUNCTION current_viewer_id()
RETURNS UUID
LANGUAGE SQL
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('app.viewer_id', true), '')::UUID,
    NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID
  );
$$;

-- 4. COMPREHENSIVE RLS POLICIES
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE mutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE saves ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE appeals ENABLE ROW LEVEL SECURITY;
ALTER TABLE deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE age_verification_state ENABLE ROW LEVEL SECURITY;

-- Profiles: active public/private profile metadata readable (no credentials); only owner mutates
DROP POLICY IF EXISTS profiles_select_policy ON profiles;
CREATE POLICY profiles_select_policy ON profiles
  FOR SELECT USING (account_status = 'active' OR id = current_viewer_id());
DROP POLICY IF EXISTS profiles_update_own ON profiles;
CREATE POLICY profiles_update_own ON profiles
  FOR UPDATE USING (id = current_viewer_id());

-- Owner-only tables
DROP POLICY IF EXISTS user_settings_owner_policy ON user_settings;
CREATE POLICY user_settings_owner_policy ON user_settings
  FOR ALL USING (user_id = current_viewer_id());

DROP POLICY IF EXISTS consent_records_owner_policy ON consent_records;
CREATE POLICY consent_records_owner_policy ON consent_records
  FOR ALL USING (user_id = current_viewer_id());

DROP POLICY IF EXISTS mutes_owner_policy ON mutes;
CREATE POLICY mutes_owner_policy ON mutes
  FOR ALL USING (muter_id = current_viewer_id());

DROP POLICY IF EXISTS saves_owner_only_policy ON saves;
CREATE POLICY saves_owner_only_policy ON saves
  FOR ALL USING (user_id = current_viewer_id());

DROP POLICY IF EXISTS notifications_owner_only_policy ON notifications;
CREATE POLICY notifications_owner_only_policy ON notifications
  FOR ALL USING (recipient_id = current_viewer_id());

DROP POLICY IF EXISTS appeals_owner_only_policy ON appeals;
CREATE POLICY appeals_owner_only_policy ON appeals
  FOR ALL USING (appellant_id = current_viewer_id());

DROP POLICY IF EXISTS reports_reporter_only_policy ON reports;
CREATE POLICY reports_reporter_only_policy ON reports
  FOR SELECT USING (reporter_id = current_viewer_id());
DROP POLICY IF EXISTS reports_insert_own_policy ON reports;
CREATE POLICY reports_insert_own_policy ON reports
  FOR INSERT WITH CHECK (reporter_id = current_viewer_id());

DROP POLICY IF EXISTS deletion_requests_owner_policy ON deletion_requests;
CREATE POLICY deletion_requests_owner_policy ON deletion_requests
  FOR ALL USING (user_id = current_viewer_id());

DROP POLICY IF EXISTS data_exports_owner_policy ON data_exports;
CREATE POLICY data_exports_owner_policy ON data_exports
  FOR ALL USING (user_id = current_viewer_id());

DROP POLICY IF EXISTS age_verification_owner_policy ON age_verification_state;
CREATE POLICY age_verification_owner_policy ON age_verification_state
  FOR SELECT USING (user_id = current_viewer_id());

-- Participant-scoped social graph tables
DROP POLICY IF EXISTS blocks_participant_select ON blocks;
CREATE POLICY blocks_participant_select ON blocks
  FOR SELECT USING (blocker_id = current_viewer_id() OR blocked_id = current_viewer_id());
DROP POLICY IF EXISTS blocks_owner_write ON blocks;
CREATE POLICY blocks_owner_write ON blocks
  FOR ALL USING (blocker_id = current_viewer_id());

DROP POLICY IF EXISTS follows_select_policy ON follows;
CREATE POLICY follows_select_policy ON follows
  FOR SELECT USING (follower_id = current_viewer_id() OR followee_id = current_viewer_id());
DROP POLICY IF EXISTS follows_owner_write ON follows;
CREATE POLICY follows_owner_write ON follows
  FOR ALL USING (follower_id = current_viewer_id());

DROP POLICY IF EXISTS follow_requests_participant_policy ON follow_requests;
CREATE POLICY follow_requests_participant_policy ON follow_requests
  FOR SELECT USING (requester_id = current_viewer_id() OR target_id = current_viewer_id());
DROP POLICY IF EXISTS follow_requests_insert_policy ON follow_requests;
CREATE POLICY follow_requests_insert_policy ON follow_requests
  FOR INSERT WITH CHECK (requester_id = current_viewer_id());
DROP POLICY IF EXISTS follow_requests_target_manage ON follow_requests;
CREATE POLICY follow_requests_target_manage ON follow_requests
  FOR DELETE USING (target_id = current_viewer_id() OR requester_id = current_viewer_id());

-- Posts: NON-RECURSIVE policy calling can_view_post_attrs on row columns directly
DROP POLICY IF EXISTS posts_can_view_policy ON posts;
CREATE POLICY posts_can_view_policy ON posts
  FOR SELECT USING (
    author_id = current_viewer_id()
    OR can_view_post_attrs(current_viewer_id(), author_id, visibility, publication_status, moderation_status)
  );
DROP POLICY IF EXISTS posts_owner_write_policy ON posts;
CREATE POLICY posts_owner_write_policy ON posts
  FOR ALL USING (author_id = current_viewer_id());

-- Media assets: owner or anyone who can view a published post referencing it
DROP POLICY IF EXISTS media_assets_owner_write ON media_assets;
CREATE POLICY media_assets_owner_write ON media_assets
  FOR ALL USING (owner_id = current_viewer_id());
DROP POLICY IF EXISTS media_assets_select_policy ON media_assets;
CREATE POLICY media_assets_select_policy ON media_assets
  FOR SELECT USING (
    owner_id = current_viewer_id()
    OR (
      processing_status = 'ready'
      AND scan_status = 'clean'
      AND EXISTS (
        SELECT 1
        FROM post_media pm
        JOIN posts p ON p.id = pm.post_id
        WHERE pm.media_id = media_assets.id
          AND can_view_post_attrs(current_viewer_id(), p.author_id, p.visibility, p.publication_status, p.moderation_status)
      )
    )
  );

-- Likes & Comments: gated by can_view(viewer, post_id)
DROP POLICY IF EXISTS likes_select_policy ON likes;
CREATE POLICY likes_select_policy ON likes
  FOR SELECT USING (can_view(current_viewer_id(), post_id));
DROP POLICY IF EXISTS likes_owner_write_policy ON likes;
CREATE POLICY likes_owner_write_policy ON likes
  FOR ALL USING (user_id = current_viewer_id() AND can_view(current_viewer_id(), post_id));

DROP POLICY IF EXISTS comments_select_policy ON comments;
CREATE POLICY comments_select_policy ON comments
  FOR SELECT USING (can_view(current_viewer_id(), post_id));
DROP POLICY IF EXISTS comments_owner_insert_policy ON comments;
CREATE POLICY comments_owner_insert_policy ON comments
  FOR INSERT WITH CHECK (author_id = current_viewer_id() AND can_view(current_viewer_id(), post_id));
DROP POLICY IF EXISTS comments_owner_delete_policy ON comments;
CREATE POLICY comments_owner_delete_policy ON comments
  FOR DELETE USING (author_id = current_viewer_id());
