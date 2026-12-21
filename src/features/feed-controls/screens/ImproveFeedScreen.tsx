import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Info, RotateCcw, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { InterestCategory, PostItem } from '@/contracts';
import { INTEREST_LABELS } from '@/lib/format';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';

const ALL_TOPICS = Object.keys(INTEREST_LABELS) as InterestCategory[];

export function ImproveFeedScreen({
  post,
  onClose,
}: {
  post: PostItem;
  onClose: () => void;
}) {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const setFeedMode = useAppStore((s) => s.setFeedMode);
  const pushToast = useAppStore((s) => s.pushToast);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);

  const reasonQuery = useQuery({
    queryKey: ['rec-reason', activeUserId, post.id],
    queryFn: () => projectXService.getRecommendationReason(activeUserId, post.id),
  });

  const prefsQuery = useQuery({
    queryKey: ['rec-prefs', activeUserId],
    queryFn: () => projectXService.getRecommendationPreferences(activeUserId!),
    enabled: Boolean(activeUserId),
  });

  const prefs = prefsQuery.data;

  async function toggleTopicPreference(topic: InterestCategory, target: 'more' | 'less') {
    if (!activeUserId || !prefs || busy) return;
    setBusy(true);
    const interested = new Set(prefs.interestedTopics);
    const avoided = new Set(prefs.avoidedTopics);
    if (target === 'more') {
      if (interested.has(topic)) interested.delete(topic);
      else {
        interested.add(topic);
        avoided.delete(topic);
      }
    } else {
      if (avoided.has(topic)) avoided.delete(topic);
      else {
        avoided.add(topic);
        interested.delete(topic);
      }
    }
    try {
      await projectXService.updateRecommendationPreferences(activeUserId, {
        interestedTopics: Array.from(interested),
        avoidedTopics: Array.from(avoided),
      });
      await queryClient.invalidateQueries({ queryKey: ['rec-prefs', activeUserId] });
      await queryClient.invalidateQueries({ queryKey: ['feed'] });
      pushToast('success', 'Topic preferences updated');
    } catch {
      pushToast('error', 'Could not save topic preference');
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    if (!activeUserId) return;
    setBusy(true);
    try {
      await projectXService.resetRecommendations(activeUserId);
      setConfirmReset(false);
      await queryClient.invalidateQueries({ queryKey: ['rec-prefs', activeUserId] });
      await queryClient.invalidateQueries({ queryKey: ['feed'] });
      pushToast('success', 'Recommendation preferences reset');
    } catch {
      pushToast('error', 'Could not reset recommendations');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Section A — Why am I seeing this? */}
      <div
        className="rounded-[18px] border p-4"
        style={{ backgroundColor: 'var(--studio-card)', borderColor: 'var(--studio-border)' }}
      >
        <div className="flex items-center gap-2 text-[14px] font-semibold">
          <Info className="h-4 w-4" style={{ color: 'var(--studio-accent)' }} />
          <span>Why am I seeing this?</span>
        </div>
        <p
          className="mt-1.5 text-[13px] leading-relaxed"
          style={{ color: 'var(--studio-ink-secondary)' }}
        >
          {reasonQuery.isLoading
            ? 'Checking recommendation source…'
            : reasonQuery.data?.label ?? 'Unable to determine recommendation source.'}
        </p>
      </div>

      {/* Section B — Topic Preferences */}
      <div
        className="rounded-[18px] border p-4 space-y-3"
        style={{ backgroundColor: 'var(--studio-card)', borderColor: 'var(--studio-border)' }}
      >
        <div className="text-[14px] font-semibold">Content preferences</div>
        <div className="space-y-2">
          {ALL_TOPICS.map((topic) => {
            const isMore = prefs?.interestedTopics.includes(topic) ?? false;
            const isLess = prefs?.avoidedTopics.includes(topic) ?? false;
            return (
              <div
                key={topic}
                className="flex items-center justify-between gap-2 py-1"
              >
                <span className="text-[13px]" style={{ color: 'var(--studio-ink)' }}>
                  {INTEREST_LABELS[topic]}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy || !activeUserId}
                    aria-pressed={isMore}
                    aria-label={`Show more ${INTEREST_LABELS[topic]}`}
                    onClick={() => void toggleTopicPreference(topic, 'more')}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition active:scale-95 disabled:opacity-50"
                    style={{
                      backgroundColor: isMore ? 'var(--studio-accent)' : 'var(--studio-tile)',
                      borderColor: isMore ? 'var(--studio-accent)' : 'var(--studio-border)',
                      color: isMore ? 'var(--studio-accent-ink)' : 'var(--studio-ink-secondary)',
                    }}
                  >
                    <ThumbsUp className="h-3 w-3" />
                    More
                  </button>
                  <button
                    type="button"
                    disabled={busy || !activeUserId}
                    aria-pressed={isLess}
                    aria-label={`Show less ${INTEREST_LABELS[topic]}`}
                    onClick={() => void toggleTopicPreference(topic, 'less')}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition active:scale-95 disabled:opacity-50"
                    style={{
                      backgroundColor: isLess ? 'var(--studio-ink)' : 'var(--studio-tile)',
                      borderColor: isLess ? 'var(--studio-ink)' : 'var(--studio-border)',
                      color: isLess ? 'var(--studio-sheet)' : 'var(--studio-ink-secondary)',
                    }}
                  >
                    <ThumbsDown className="h-3 w-3" />
                    Less
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section C — Feed Experience */}
      <div
        className="rounded-[18px] border p-4 space-y-2.5"
        style={{ backgroundColor: 'var(--studio-card)', borderColor: 'var(--studio-border)' }}
      >
        <div className="text-[14px] font-semibold">Feed experience</div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setFeedMode('for-you');
              onClose();
              navigate('/');
            }}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border text-[12px] font-medium transition active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--studio-tile)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-ink)',
            }}
          >
            <Check className="h-3.5 w-3.5" />
            Personalized
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedMode('following');
              onClose();
              navigate('/');
            }}
            className="flex min-h-[44px] items-center justify-center rounded-[12px] border text-[12px] font-medium transition active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--studio-tile)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-ink)',
            }}
          >
            Chronological Following
          </button>
        </div>
      </div>

      {/* Section D — Reset Recommendations */}
      <div
        className="rounded-[18px] border p-4 space-y-2.5"
        style={{ backgroundColor: 'var(--studio-card)', borderColor: 'var(--studio-border)' }}
      >
        <div className="text-[14px] font-semibold">Reset recommendation preferences</div>
        <p className="text-[12px] leading-relaxed" style={{ color: 'var(--studio-ink-secondary)' }}>
          Clears topic boosts, avoided topics, and negative feedback signals. Follows, saved posts, and safety records are not affected.
        </p>
        {confirmReset ? (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmReset(false)}
              className="min-h-[40px] flex-1 rounded-[12px] text-[12px] font-medium"
              style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReset()}
              className="min-h-[40px] flex-1 rounded-[12px] text-[12px] font-semibold"
              style={{ backgroundColor: 'var(--studio-accent)', color: 'var(--studio-accent-ink)' }}
            >
              Confirm reset
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!activeUserId}
            onClick={() => setConfirmReset(true)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[12px] px-4 text-[13px] font-medium transition active:scale-[0.98] disabled:opacity-50"
            style={{ backgroundColor: 'var(--studio-tile)', color: 'var(--studio-ink)' }}
          >
            <RotateCcw className="h-4 w-4" />
            Reset preferences
          </button>
        )}
      </div>
    </div>
  );
}
