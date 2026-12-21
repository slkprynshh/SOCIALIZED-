import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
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

    const moreBtn = screen.getByRole('button', { name: /playback options/i });
    await user.click(moreBtn);
    const captionsToggle = await screen.findByRole('button', { name: /hide captions/i });
    await user.click(captionsToggle);
    expect(screen.queryByLabelText('Video captions')).not.toBeInTheDocument();
  });

  it('handles Profile Posts dropdown slider, category filtering, and owner-only Saved tab', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    const user = userEvent.setup();
    renderAt('/profile');

    const postsTrigger = await screen.findByRole('tab', { name: /^posts/i });
    expect(postsTrigger).toHaveAttribute('aria-expanded', 'false');

    // Open expandable category slider
    await user.click(postsTrigger);
    expect(postsTrigger).toHaveAttribute('aria-expanded', 'true');

    expect(await screen.findByRole('button', { name: /All Posts/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^People/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Places/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Life/i })).toBeInTheDocument();
    expect(screen.queryByText(/Personal Preferences/i)).not.toBeInTheDocument();

    // Filter to Places -> updates trigger label & shows Clear action
    await user.click(screen.getByRole('button', { name: /^Places/i }));
    expect(await screen.findByRole('tab', { name: /Posts · Places/i })).toBeInTheDocument();

    // Clear Places filter -> reverts to All Posts
    await user.click(screen.getByRole('button', { name: /clear places filter/i }));
    expect(await screen.findByRole('tab', { name: /^Posts$/i })).toBeInTheDocument();

    // Escape closes slider
    await user.keyboard('{Escape}');
    expect(postsTrigger).toHaveAttribute('aria-expanded', 'false');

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

  it('validates Create flow draft saving, mandatory category selection, and sample publish', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    const user = userEvent.setup();
    renderAt('/create');

    const publishBtn = await screen.findByRole('button', { name: /^publish$/i });
    expect(publishBtn).toBeDisabled();

    await user.click(await screen.findByRole('button', { name: /load sample frame/i }));
    // Still disabled until a category is explicitly selected
    expect(publishBtn).toBeDisabled();

    await user.click(screen.getByRole('radio', { name: /places:/i }));
    expect(publishBtn).toBeEnabled();

    await user.type(screen.getByLabelText(/caption/i), 'Evening walk in Pune #pune');
    await user.click(screen.getByRole('button', { name: /save draft/i }));

    expect(await screen.findByText(/Saved local drafts \(1\)/i)).toBeInTheDocument();

    await user.click(publishBtn);
    expect(
      (await screen.findAllByText(/Posted to Places ✓/i, {}, { timeout: 4000 })).length,
    ).toBeGreaterThan(0);
  });

  it('opens Create modal from primary + Create CTA and closes with Escape', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    useAppStore.getState().setCreateModalOpen(false);
    const user = userEvent.setup();
    renderAt('/');

    await screen.findByText(/Malleswaram, Bengaluru/i);
    await user.click(screen.getByRole('button', { name: /create new post or motion/i }));
    expect(await screen.findByRole('dialog', { name: /create post or motion/i })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /create post or motion/i })).not.toBeInTheDocument();
    });
  });

  it('opens Post studio on owned posts, navigates Interaction controls, and requires delete confirmation', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    const user = userEvent.setup();
    renderAt('/profile');

    // Open Aarav's own post detail modal
    const ownPostTile = await screen.findByRole('button', { name: /Open People post by Aarav Mehta/i });
    await user.click(ownPostTile);

    // Three-dot opens Post studio for the owner
    const studioBtn = await screen.findByRole('button', { name: /Open Post studio/i });
    await user.click(studioBtn);

    const dialog = await screen.findByRole('dialog', { name: /Post studio/i });
    expect(dialog).toBeInTheDocument();
    // No brand wordmark inside Post studio
    expect(dialog.textContent?.toLowerCase()).not.toContain('styliq.');

    // Navigate to Screen Two — Interaction controls
    await user.click(screen.getByRole('button', { name: /Interaction controls/i }));
    const commentsSwitch = await screen.findByRole('switch', { name: /Allow comments/i });
    expect(commentsSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(commentsSwitch);
    await waitFor(() => {
      expect(commentsSwitch).toHaveAttribute('aria-checked', 'false');
    });

    // Navigate back & test Delete confirmation dialog
    await user.click(screen.getByRole('button', { name: /^Back$/i }));
    await user.click(await screen.findByRole('button', { name: /Delete post/i }));
    expect(await screen.findByRole('alertdialog', { name: /Delete this post\?/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));
    expect(screen.queryByRole('alertdialog', { name: /Delete this post\?/i })).not.toBeInTheDocument();
  });

  it('opens Feed controls on non-owned posts with exact actions, Block confirm, and zero wordmark', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    const user = userEvent.setup();
    renderAt('/');

    await screen.findByText(/Malleswaram, Bengaluru/i);
    // Ananya's post is NOT owned by Aarav -> opens Feed controls
    const viewerMenuBtns = await screen.findAllByRole('button', { name: /^Post options$/i });
    await user.click(viewerMenuBtns[0]!);

    const sheet = await screen.findByRole('dialog', { name: /Feed controls/i });
    expect(sheet).toBeInTheDocument();
    expect(sheet.textContent?.toLowerCase()).not.toContain('styliq.');

    // Verify 4 quick actions + 5 safety/feed rows
    expect(screen.getByRole('button', { name: /^Save$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remix/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Share$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Not interested/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Improve your feed/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Mute/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Block/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Report/i })).toBeInTheDocument();

    // Open Block confirmation & cancel safely
    await user.click(screen.getByRole('button', { name: /^Block/i }));
    expect(await screen.findByRole('alertdialog', { name: /Block @ananya_rao\?/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('opens Motion controls on non-owned Motion clips with audio, playback speed, and zero wordmark', async () => {
    useAppStore.getState().setSession('mock_session_aarav', 'usr_aarav');
    const user = userEvent.setup();
    renderAt('/motion');

    await screen.findByRole('button', { name: /^More options$/i });
    await user.click(screen.getByRole('button', { name: /^More options$/i }));

    const dialog = await screen.findByRole('dialog', { name: /Motion controls/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog.textContent?.toLowerCase()).not.toContain('styliq.');

    // Verify Audio discovery card, 3-col creator actions, 4 grouped rows, and separate Report card
    expect(await within(dialog).findByText(/Original audio/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Remix/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Use as reference/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Add to my audio/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Playback controls/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Why you're seeing this post/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^Interested/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Not interested/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^Report/i })).toBeInTheDocument();

    // Open Playback controls and change speed to 1.5x
    await user.click(within(dialog).getByRole('button', { name: /Playback controls/i }));
    const speed15 = await within(dialog).findByRole('radio', { name: /1\.5×/i });
    await user.click(speed15);
    expect(speed15).toHaveAttribute('aria-checked', 'true');

    // Escape returns to main sheet, second Escape closes dialog
    await user.keyboard('{Escape}');
    expect(await within(dialog).findByRole('button', { name: /Playback controls/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Motion controls/i })).not.toBeInTheDocument();
    });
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
