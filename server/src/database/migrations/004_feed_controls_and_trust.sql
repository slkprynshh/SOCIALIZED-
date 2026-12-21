-- STYLIQ Migration 004: Feed Control, User Trust, Report History & RLS Alignment
-- Additive, non-destructive migration.

-- 1. Persist explicit STYLIQ pillar on posts
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS pillar VARCHAR(16) NULL CHECK (pillar IN ('people', 'places', 'life'));

-- 2. Align age verification statuses with application contract
ALTER TABLE public.age_verification_state
  DROP CONSTRAINT IF EXISTS age_verification_state_status_check;
ALTER TABLE public.age_verification_state
  ADD CONSTRAINT age_verification_state_status_check
  CHECK (status IN ('unverified', 'self_declared', 'pending', 'verified_18_plus', 'rejected', 'restricted', 'expired'));

-- 3. Add mute scope support
ALTER TABLE public.mutes
  ADD COLUMN IF NOT EXISTS scope VARCHAR(16) NOT NULL DEFAULT 'all'
  CHECK (scope IN ('posts', 'motion', 'all'));

-- 4. Topic preferences for transparent Improve Your Feed control
CREATE TABLE IF NOT EXISTS public.user_topic_preferences (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  topic VARCHAR(32) NOT NULL,
  preference VARCHAR(16) NOT NULL CHECK (preference IN ('more', 'less')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, topic)
);

-- 5. Report status transparency history
CREATE TABLE IF NOT EXISTS public.report_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  status VARCHAR(24) NOT NULL CHECK (status IN ('submitted', 'under_review', 'review_completed', 'action_taken', 'no_violation_found')),
  note_public TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_history_report_created
  ON public.report_status_history (report_id, created_at DESC);

-- 6. Strengthen non-recursive visibility helper to exclude archived & deleted posts
CREATE OR REPLACE FUNCTION public.can_view_post_attrs(
  p_viewer_id UUID,
  p_author_id UUID,
  p_visibility VARCHAR,
  p_publication_status VARCHAR,
  p_moderation_status VARCHAR,
  p_archived_at TIMESTAMPTZ DEFAULT NULL,
  p_deleted_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles a
    WHERE a.id = p_author_id
      AND a.account_status = 'active'
      AND p_publication_status = 'published'
      AND p_moderation_status = 'approved'
      AND p_deleted_at IS NULL
      AND (
        p_author_id = p_viewer_id
        OR (
          p_archived_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM public.blocks b
            WHERE (b.blocker_id = p_viewer_id AND b.blocked_id = p_author_id)
               OR (b.blocker_id = p_author_id AND b.blocked_id = p_viewer_id)
          )
          AND p_visibility <> 'private'
          AND (
            (p_visibility = 'public' AND a.privacy = 'public')
            OR EXISTS (
              SELECT 1 FROM public.follows f
              WHERE f.follower_id = p_viewer_id AND f.followee_id = p_author_id
            )
          )
        )
      )
  );
$$;

-- 7. Allow post owners to delete comments on their own posts (Manage comments)
DROP POLICY IF EXISTS comments_owner_delete_policy ON public.comments;
CREATE POLICY comments_owner_delete_policy ON public.comments
  FOR DELETE USING (
    author_id = public.current_viewer_id()
    OR EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = comments.post_id
        AND p.author_id = public.current_viewer_id()
    )
  );

-- 8. RLS on new trust & preference tables
ALTER TABLE public.user_topic_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_topic_prefs_owner_policy ON public.user_topic_preferences;
CREATE POLICY user_topic_prefs_owner_policy ON public.user_topic_preferences
  FOR ALL USING (user_id = public.current_viewer_id());

ALTER TABLE public.report_status_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS report_history_reporter_select ON public.report_status_history;
CREATE POLICY report_history_reporter_select ON public.report_status_history
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = report_status_history.report_id
        AND r.reporter_id = public.current_viewer_id()
    )
  );
