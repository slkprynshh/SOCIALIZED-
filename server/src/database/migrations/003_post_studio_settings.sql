-- STYLIQ Migration 003: Post Studio Settings, Lifecycle, Pinning & Cover Metadata
-- Additive, non-destructive migration preserving existing posts and engagement records.

ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS comments_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS show_like_count BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS show_share_count BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS reuse_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS hide_location BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS hide_from_discovery BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS pin_position SMALLINT NULL CHECK (pin_position BETWEEN 1 AND 3),
  ADD COLUMN IF NOT EXISTS cover_media_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS cover_crop JSONB NULL,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_posts_author_pinned
  ON public.posts (author_id, pin_position)
  WHERE pinned_at IS NOT NULL AND archived_at IS NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_posts_author_archived
  ON public.posts (author_id, archived_at DESC)
  WHERE archived_at IS NOT NULL AND deleted_at IS NULL;
