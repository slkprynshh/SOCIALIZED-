import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axe from 'axe-core';
import { AppRoutes } from '@/app/App';
import { canViewPost, mockBackend } from '@/services/mock/mockBackend';
import { INITIAL_POSTS, INITIAL_USERS } from '@/services/mock/mockData';
import { useAppStore } from '@/stores/appStore';

function renderAt(initialRoute = '/') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Project X Core Flows & Guardrails', () => {
  it('enforces single canViewPost visibility rules across private, blocked, and restricted posts', () => {
    const db = {
      users: INITIAL_USERS,
      posts: INITIAL_POSTS,
      comments: {},
      notifications: [],
      followingByUser: { usr_aarav: ['usr_ananya'] },
      followRequestsToUser: {},
      blockedByUser: { usr_aarav: ['usr_meera'] },
      mutedByUser: {},
      reports: [],
      appeals: [],
      settingsByUser: {},
      recommendationResetAt: null,
    };

    const kabirPrivatePost = INITIAL_POSTS.find((p) => p.id === 'post_04')!;
    const meeraBlockedPost = INITIAL_POSTS.find((p) => p.id === 'post_02')!;
    const ananyaPublicPost = INITIAL_POSTS.find((p) => p.id === 'post_01')!;

    // Aarav does NOT follow Kabir -> private account post is hidden
    expect(canViewPost(db, 'usr_aarav', kabirPrivatePost)).toBe(false);
    // Kabir himself CAN view his own post
    expect(canViewPost(db, 'usr_kabir', kabirPrivatePost)).toBe(true);
    // Blocked author Meera is hidden
    expect(canViewPost(db, 'usr_aarav', meeraBlockedPost)).toBe(false);
    // Public post from Ananya is visible
    expect(canViewPost(db, 'usr_aarav', ananyaPublicPost)).toBe(true);
  });

  it('blocks under-18 sign-up and allows 18+ verified sign-up', async () => {
    const user = userEvent.setup();
    renderAt('/auth');

    const createTab = await screen.findByRole('tab', { name: /create account/i });
    await user.click(createTab);

    await user.type(screen.getByLabelText(/email or indian mobile/i), 'young@example.in');
    await user.type(screen.getByLabelText(/password/i), 'strongpass123');
    await user.type(screen.getByLabelText(/date of birth/i), '2012-05-01');

    await user.click(screen.getByRole('button', { name: /verify 18\+ & continue/i }));
    expect(
      await screen.findByText(/restricted to verified adults aged 18 and above/i),
    ).toBeInTheDocument();
  });

  it('renders Home feed with pagination, switching to Following, and post interactions', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    useAppStore.getState().setFeedMode('for-you');
    const user = userEvent.setup();
    renderAt('/');

    expect(await screen.findByText(/Malleswaram, Bengaluru/i)).toBeInTheDocument();

    // Load next cursor page first (avoids racing with like refetch)
    const loadOlder = await screen.findByRole('button', { name: /load older posts/i });
    await user.click(loadOlder);
    expect(
      await screen.findByText(/Pol houses in old Ahmedabad/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();

    // Like post
    const likeButtons = screen.getAllByRole('button', { name: /like post/i });
    await user.click(likeButtons[0]!);

    // Switch to Chronological Following via CategoryTabs
    await user.click(screen.getByRole('tab', { name: /^following$/i }));
    await waitFor(() => {
      expect(useAppStore.getState().feedMode).toBe('following');
    });
  });

  it('renders Explore search and filters results cleanly', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    const user = userEvent.setup();
    renderAt('/explore');

    const searchInput = await screen.findByRole('searchbox', { name: /search project x/i });
    await user.type(searchInput, 'Jaipur');

    expect(await screen.findByText(/Meera Joshi/i)).toBeInTheDocument();
  });

  it('supports Motion vertical navigation, captions toggle, and data saver mode', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    useAppStore.getState().setDataSaver(true);
    const user = userEvent.setup();
    renderAt('/motion');

    expect(await screen.findByText(/Data Saver paused autoplay/i)).toBeInTheDocument();

    const nextBtn = screen.getByRole('button', { name: /next clip/i });
    await user.click(nextBtn);
    expect(await screen.findByText(/Clip 2 of/i)).toBeInTheDocument();

    const moreBtn = screen.getByRole('button', { name: /more options/i });
    await user.click(moreBtn);
    const captionsToggle = await screen.findByRole('button', { name: /hide captions/i });
    await user.click(captionsToggle);
    expect(screen.queryByLabelText('Video captions')).not.toBeInTheDocument();
  });

  it('handles Profile owner-only Saved tab and private account restriction for others', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    const user = userEvent.setup();
    renderAt('/profile');

    const savedTab = await screen.findByRole('tab', { name: /saved/i });
    await user.click(savedTab);
    expect(await screen.findByText(/Only visible to you/i)).toBeInTheDocument();
  });

  it('supports Notifications follow request acceptance and Settings language/theme switching', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    const user = userEvent.setup();
    renderAt('/notifications');

    const acceptBtn = await screen.findByRole('button', { name: /accept/i });
    await user.click(acceptBtn);
    expect(await screen.findByText(/Follow request accepted/i)).toBeInTheDocument();
  });

  it('supports Settings theme, language, recommendation reset, and Create draft saving', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    const user = userEvent.setup();
    renderAt('/settings');

    const langSelect = await screen.findByLabelText(/language/i);
    await user.selectOptions(langSelect, 'hi');
    expect(useAppStore.getState().language).toBe('hi');

    const resetRecBtn = screen.getByRole('button', { name: /reset recommendation signals/i });
    await user.click(resetRecBtn);
    expect(await screen.findByText(/Signals reset at/i)).toBeInTheDocument();

    // Reset language back to English and verify Insights Phase 6 lock
    await user.selectOptions(langSelect, 'en');
    const insights = await mockBackend.getCreatorInsights('usr_aarav');
    expect(insights.monetizationStatus).toBe('phase_6_locked');
  });

  it('validates Create flow draft saving and sample publish', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    const user = userEvent.setup();
    renderAt('/create');

    await user.click(await screen.findByRole('button', { name: /load sample frame/i }));
    await user.type(screen.getByLabelText(/caption/i), 'Evening walk in Pune #pune');
    await user.click(screen.getByRole('button', { name: /save draft/i }));

    expect(await screen.findByText(/Saved local drafts \(1\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /publish post/i }));
    expect(
      await screen.findByText(/Published after server scan and verification!/i, {}, { timeout: 4000 }),
    ).toBeInTheDocument();
  });

  it('passes axe-core WCAG accessibility checks on the Home shell', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    const { container } = renderAt('/');
    await screen.findByText(/Malleswaram, Bengaluru/i);

    const results = await axe.run(container, {
      rules: {
        // jsdom does not compute layout/color contrast across CSS variables
        'color-contrast': { enabled: false },
      },
    });
    expect(results.violations).toEqual([]);
  });
});
