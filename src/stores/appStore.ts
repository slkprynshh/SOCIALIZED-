import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { SupportedLanguage, ThemePreference } from '@/contracts';
import { detectConstrainedConnection } from '@/lib/format';

export interface ToastMessage {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  message: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export interface LocalDraft {
  id: string;
  caption: string;
  locationLabel: string;
  category: string;
  visibility: 'public' | 'followers' | 'private';
  mediaName: string;
  mediaKind: 'image' | 'video';
  altText: string;
  updatedAt: string;
}

interface AppState {
  theme: ThemePreference;
  language: SupportedLanguage;
  dataSaver: boolean;
  reduceMotion: boolean;
  feedMode: 'for-you' | 'following';
  activePillar: 'people' | 'places' | 'life';
  isOffline: boolean;
  createModalOpen: boolean;
  createDefaultPillar: 'people' | 'places' | 'life' | null;
  sessionToken: string | null;
  activeUserId: string | null;
  toasts: ToastMessage[];
  drafts: LocalDraft[];
  recentSearches: string[];

  setTheme: (theme: ThemePreference) => void;
  setLanguage: (language: SupportedLanguage) => void;
  setDataSaver: (enabled: boolean) => void;
  setReduceMotion: (enabled: boolean) => void;
  setFeedMode: (mode: 'for-you' | 'following') => void;
  setActivePillar: (pillar: 'people' | 'places' | 'life') => void;
  setOffline: (offline: boolean) => void;
  setCreateModalOpen: (open: boolean, defaultPillar?: 'people' | 'places' | 'life' | null) => void;
  setSession: (token: string | null, userId: string | null) => void;
  pushToast: (
    tone: ToastMessage['tone'],
    message: string,
    action?: ToastMessage['action'],
  ) => void;
  dismissToast: (id: string) => void;
  saveDraft: (draft: LocalDraft) => void;
  deleteDraft: (id: string) => void;
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      theme: 'light',
      language: 'en',
      dataSaver: detectConstrainedConnection(),
      reduceMotion: false,
      feedMode: 'for-you',
      activePillar: 'people',
      isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
      createModalOpen: false,
      createDefaultPillar: null,
      sessionToken: 'mock_session_aarav',
      activeUserId: 'usr_aarav',
      toasts: [],
      drafts: [],
      recentSearches: ['Jaipur stepwells', 'monsoon street photography', 'linen kurta GRWM'],

      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setDataSaver: (dataSaver) => set({ dataSaver }),
      setReduceMotion: (reduceMotion) => set({ reduceMotion }),
      setFeedMode: (feedMode) => set({ feedMode }),
      setActivePillar: (activePillar) => set({ activePillar }),
      setOffline: (isOffline) => set({ isOffline }),
      setCreateModalOpen: (createModalOpen, defaultPillar = null) =>
        set({
          createModalOpen,
          createDefaultPillar: createModalOpen ? defaultPillar : null,
        }),
      setSession: (sessionToken, activeUserId) => set({ sessionToken, activeUserId }),
      pushToast: (tone, message, action) =>
        set((state) => ({
          toasts: [
            ...state.toasts.slice(-3),
            {
              id: `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              tone,
              message,
              action,
            },
          ],
        })),
      dismissToast: (id) =>
        set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
      saveDraft: (draft) =>
        set((state) => ({
          drafts: [draft, ...state.drafts.filter((d) => d.id !== draft.id)].slice(0, 10),
        })),
      deleteDraft: (id) =>
        set((state) => ({ drafts: state.drafts.filter((d) => d.id !== id) })),
      addRecentSearch: (query) =>
        set((state) => {
          const clean = query.trim();
          if (!clean) return state;
          const filtered = state.recentSearches.filter(
            (q) => q.toLowerCase() !== clean.toLowerCase(),
          );
          return { recentSearches: [clean, ...filtered].slice(0, 8) };
        }),
      clearRecentSearches: () => set({ recentSearches: [] }),
    }),
    {
      name: 'project_x_preferences_v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        theme: state.theme,
        language: state.language,
        dataSaver: state.dataSaver,
        reduceMotion: state.reduceMotion,
        feedMode: state.feedMode,
        sessionToken: state.sessionToken,
        activeUserId: state.activeUserId,
        drafts: state.drafts,
        recentSearches: state.recentSearches,
      }),
    },
  ),
);
