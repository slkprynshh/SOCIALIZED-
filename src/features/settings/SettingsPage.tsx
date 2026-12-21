import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  Globe,
  LogOut,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { isMockBackend } from '@/config/env';
import type { SupportedLanguage, ThemePreference } from '@/contracts';
import { LANGUAGE_LABELS, t } from '@/lib/i18n';
import { mockBackend } from '@/services/mock/mockBackend';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Badge, Button, Card } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';

export function SettingsPage() {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const dataSaver = useAppStore((s) => s.dataSaver);
  const setDataSaver = useAppStore((s) => s.setDataSaver);
  const reduceMotion = useAppStore((s) => s.reduceMotion);
  const setReduceMotion = useAppStore((s) => s.setReduceMotion);
  const setFeedMode = useAppStore((s) => s.setFeedMode);
  const setSession = useAppStore((s) => s.setSession);
  const pushToast = useAppStore((s) => s.pushToast);

  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [appealTargetId, setAppealTargetId] = useState('');
  const [appealReason, setAppealReason] = useState('');
  const [lastRecReset, setLastRecReset] = useState<string | null>(null);

  const safetyListsQuery = useQuery({
    queryKey: ['safety-lists', activeUserId],
    queryFn: () => projectXService.getBlockedAndMuted(activeUserId!),
    enabled: Boolean(activeUserId),
  });

  const appealsQuery = useQuery({
    queryKey: ['appeals'],
    queryFn: () => projectXService.getAppeals(),
  });

  const reportsQuery = useQuery({
    queryKey: ['my-reports', activeUserId],
    queryFn: () => projectXService.getMyReports(),
    enabled: Boolean(activeUserId),
  });

  async function handleResetRecommendations() {
    if (!activeUserId) return;
    const ts = await projectXService.resetRecommendations(activeUserId);
    setLastRecReset(ts);
    await queryClient.invalidateQueries({ queryKey: ['feed'] });
    pushToast('success', 'Recommendation signals reset');
  }

  async function handleExportData() {
    if (!activeUserId) return;
    const jsonString = await projectXService.exportPersonalData(activeUserId);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `project-x-dpdp-export-${activeUserId}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Personal data export downloaded');
  }

  async function handleDeleteAccount() {
    if (!activeUserId || deleteConfirmText !== 'DELETE') return;
    await projectXService.deleteAccount(activeUserId);
    setSession(null, null);
    await queryClient.clear();
    setDeleteConfirmOpen(false);
    pushToast('info', 'Account erasure request processed.');
    navigate('/auth');
  }

  async function handleSubmitAppeal(e: React.FormEvent) {
    e.preventDefault();
    if (!appealTargetId.trim() || appealReason.trim().length < 10) {
      pushToast('error', 'Enter the post/account ID and at least 10 characters explaining your appeal.');
      return;
    }
    await projectXService.submitAppeal('post', appealTargetId, appealReason);
    setAppealTargetId('');
    setAppealReason('');
    await queryClient.invalidateQueries({ queryKey: ['appeals'] });
    pushToast('success', 'Moderation appeal submitted');
  }

  function handleLogout() {
    setSession(null, null);
    queryClient.clear();
    navigate('/auth');
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-2xl font-semibold">{t(language, 'navSettings')}</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Appearance, data-saving, recommendation transparency, safety lists, and DPDP compliance.
        </p>
      </div>

      {/* Appearance & India-First Preferences */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Globe className="h-4 w-4 text-[var(--accent-primary)]" />
          <span>Appearance, Language & Data Saver</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pref-theme" className="mb-1 block text-xs font-medium">
              {t(language, 'themeLabel')}
            </label>
            <select
              id="pref-theme"
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemePreference)}
              className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
            >
              <option value="system">System default</option>
              <option value="light">Light (Warm Paper)</option>
              <option value="dark">Dark (Obsidian)</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-lang" className="mb-1 block text-xs font-medium">
              {t(language, 'languageLabel')}
            </label>
            <select
              id="pref-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
              className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
            >
              {(Object.keys(LANGUAGE_LABELS) as SupportedLanguage[]).map((code) => (
                <option key={code} value={code}>
                  {LANGUAGE_LABELS[code]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium">{t(language, 'dataSaverLabel')}</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Pauses Motion autoplay and lowers preloading on slower cellular connections.
              </div>
            </div>
            <input
              type="checkbox"
              checked={dataSaver}
              onChange={(e) => setDataSaver(e.target.checked)}
              className="h-5 w-5 accent-[var(--accent-primary)]"
            />
          </label>

          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium">Reduce motion animations</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Minimizes transitions regardless of OS setting.
              </div>
            </div>
            <input
              type="checkbox"
              checked={reduceMotion}
              onChange={(e) => setReduceMotion(e.target.checked)}
              className="h-5 w-5 accent-[var(--accent-primary)]"
            />
          </label>
        </div>
      </Card>

      {/* Recommendation Controls */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <SlidersHorizontal className="h-4 w-4 text-[var(--accent-primary)]" />
          <span>Feed & Recommendation Controls</span>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          styliq. uses transparent scoring (freshness, originality, relationship, diversity) without LLM manipulation. You can switch to chronological Following anytime or reset your signals.
        </p>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3.5 text-xs">
          <h3 className="font-semibold text-[var(--text-primary)]">Feed Transparency</h3>
          <ul className="mt-1.5 space-y-1 text-[var(--text-secondary)]">
            <li>• Chronological Following always one tap away.</li>
            <li>• Safety & privacy filters run before ranking.</li>
            <li>• Zero bias by device cost or appearance.</li>
          </ul>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setFeedMode('following');
              navigate('/');
            }}
          >
            Open chronological Following feed
          </Button>
          <Button size="sm" variant="secondary" onClick={handleResetRecommendations}>
            <RotateCcw className="h-4 w-4" />
            Reset recommendation signals
          </Button>
        </div>
        {lastRecReset ? (
          <p className="text-[11px] text-[var(--status-success)]">
            Signals reset at {new Date(lastRecReset).toLocaleTimeString()}
          </p>
        ) : null}
      </Card>

      {/* Blocked & Muted Accounts */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold">Blocked & Muted Accounts</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-medium text-[var(--text-muted)]">
              Blocked ({safetyListsQuery.data?.blocked.length ?? 0})
            </h3>
            {(safetyListsQuery.data?.blocked.length ?? 0) === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">No blocked accounts.</p>
            ) : (
              <ul className="space-y-2">
                {safetyListsQuery.data?.blocked.map((user) => (
                  <li
                    key={user.id}
                    className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-3 py-2 text-xs"
                  >
                    <span>@{user.username}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        if (!activeUserId) return;
                        await projectXService.toggleBlock(activeUserId, user.id);
                        await queryClient.invalidateQueries();
                      }}
                    >
                      Unblock
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-medium text-[var(--text-muted)]">
              Muted ({safetyListsQuery.data?.muted.length ?? 0})
            </h3>
            {(safetyListsQuery.data?.muted.length ?? 0) === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">No muted accounts.</p>
            ) : (
              <ul className="space-y-2">
                {safetyListsQuery.data?.muted.map((user) => (
                  <li
                    key={user.id}
                    className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-3 py-2 text-xs"
                  >
                    <span>@{user.username}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        if (!activeUserId) return;
                        await projectXService.toggleMute(activeUserId, user.id);
                        await queryClient.invalidateQueries();
                      }}
                    >
                      Unmute
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Card>

      {/* Moderation Appeals & IT Rules Grievance Officer */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ShieldAlert className="h-4 w-4 text-[var(--accent-primary)]" />
          <span>Moderation Appeals & India IT Rules Grievance Officer</span>
        </div>

        <form onSubmit={handleSubmitAppeal} className="space-y-3">
          <input
            type="text"
            value={appealTargetId}
            onChange={(e) => setAppealTargetId(e.target.value)}
            placeholder="Post or moderation reference ID (e.g. post_01)"
            aria-label="Appeal reference ID"
            className="min-h-[42px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-xs"
          />
          <textarea
            rows={2}
            value={appealReason}
            onChange={(e) => setAppealReason(e.target.value)}
            placeholder="Explain why the moderation action should be reviewed..."
            aria-label="Appeal explanation"
            className="w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-xs"
          />
          <Button type="submit" size="sm" variant="secondary">
            Submit moderation appeal
          </Button>
        </form>

        {(appealsQuery.data?.length ?? 0) > 0 ? (
          <ul className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
            {appealsQuery.data?.map((appeal) => (
              <li key={appeal.id} className="flex items-center justify-between text-xs">
                <span className="truncate">{appeal.targetId} — {appeal.reason}</span>
                <Badge tone="warning">{appeal.status}</Badge>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
          <strong className="text-[var(--text-primary)]">Grievance Officer (IT Rules, 2021):</strong>{' '}
          grievance-officer@projectx.example.in · Acknowledgement within 24 hours, resolution within 15 days.
        </div>
      </Card>

      {/* Report Transparency — Your Reports */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Your reports</h2>
          <span className="text-xs text-[var(--text-muted)]">
            {reportsQuery.data?.length ?? 0} submitted
          </span>
        </div>
        {(reportsQuery.data?.length ?? 0) === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Reports you submit from Feed controls appear here with their current review status.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {reportsQuery.data?.map((rep) => (
              <li key={rep.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-medium capitalize text-[var(--text-primary)]">
                    {rep.reason.replace(/_/g, ' ')}
                  </div>
                  <div className="text-[var(--text-muted)]">
                    {rep.targetType} · {new Date(rep.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <Badge tone={rep.status === 'action_taken' ? 'success' : 'neutral'}>
                  {rep.status.replace(/_/g, ' ')}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* DPDP Compliance: Export & Delete Account */}
      <Card className="p-5 space-y-4 border-[var(--status-error)]/25">
        <h2 className="text-sm font-semibold">DPDP Data Rights & Session</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={handleExportData}>
            <Download className="h-4 w-4" />
            Export personal data (JSON)
          </Button>
          <Button variant="secondary" size="sm" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
            {t(language, 'signOut')}
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDeleteConfirmOpen(true)}>
            <Trash2 className="h-4 w-4" />
            Delete account
          </Button>
          {isMockBackend ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                mockBackend.resetDemoState();
                setSession('mock_session_aarav', 'usr_aarav');
                await queryClient.invalidateQueries();
                pushToast('info', 'Mock database reset to initial state');
              }}
            >
              Reset mock demo state
            </Button>
          ) : null}
        </div>
      </Card>

      <Modal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Confirm permanent account deletion"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            Under DPDP erasure rights, your profile, posts, and social graph connections will be permanently queued for removal. Type <strong>DELETE</strong> to confirm.
          </p>
          <input
            type="text"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            aria-label="Type DELETE to confirm"
            placeholder="DELETE"
            className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleteConfirmText !== 'DELETE'}
              onClick={handleDeleteAccount}
            >
              Permanently delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
