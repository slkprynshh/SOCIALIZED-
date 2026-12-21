-- STYLIQ Migration 005: Motion Controls, Original Audio, Creative References & Playback Preferences
-- Additive, non-destructive migration. Only original/authorized audio metadata is modeled.

CREATE TABLE IF NOT EXISTS public.audio_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_post_id UUID UNIQUE NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title VARCHAR(120) NOT NULL,
  duration_sec INT,
  is_original_audio BOOLEAN NOT NULL DEFAULT TRUE,
  usage_permitted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.saved_audio (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  audio_id UUID NOT NULL REFERENCES public.audio_assets(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, audio_id)
);

CREATE TABLE IF NOT EXISTS public.creative_references (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE IF NOT EXISTS public.playback_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  speed NUMERIC(3,2) NOT NULL DEFAULT 1.00 CHECK (speed IN (0.5, 0.75, 1, 1.25, 1.5, 2)),
  loop_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  quality VARCHAR(16) NOT NULL DEFAULT 'auto' CHECK (quality IN ('auto', 'data-saver')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_audio_user ON public.saved_audio (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_creative_refs_user ON public.creative_references (user_id, created_at DESC);

ALTER TABLE public.audio_assets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS audio_assets_select_policy ON public.audio_assets;
CREATE POLICY audio_assets_select_policy ON public.audio_assets
  FOR SELECT USING (public.can_view(public.current_viewer_id(), source_post_id));

ALTER TABLE public.saved_audio ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS saved_audio_owner_policy ON public.saved_audio;
CREATE POLICY saved_audio_owner_policy ON public.saved_audio
  FOR ALL USING (user_id = public.current_viewer_id());

ALTER TABLE public.creative_references ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS creative_refs_owner_policy ON public.creative_references;
CREATE POLICY creative_refs_owner_policy ON public.creative_references
  FOR ALL USING (user_id = public.current_viewer_id());

ALTER TABLE public.playback_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS playback_prefs_owner_policy ON public.playback_preferences;
CREATE POLICY playback_prefs_owner_policy ON public.playback_preferences
  FOR ALL USING (user_id = public.current_viewer_id());
