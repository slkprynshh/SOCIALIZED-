import { useState } from 'react';
import { CheckCircle2, EyeOff, UserRoundX, VolumeX } from 'lucide-react';
import type { PostItem, ReportReason } from '@/contracts';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';

const REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'spam_or_manipulation', label: 'Spam or scams' },
  { value: 'harassment_or_hate', label: 'Harassment or bullying' },
  { value: 'hate_or_discrimination', label: 'Hate or discrimination' },
  { value: 'violence_or_dangerous', label: 'Violence or dangerous content' },
  { value: 'sexual_or_exploitative', label: 'Sexual or exploitative content' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'non_consensual_or_privacy', label: 'Privacy violation' },
  { value: 'copyright_infringement', label: 'Intellectual property violation' },
  { value: 'self_harm_concern', label: 'Self-harm or suicide-related concern' },
  { value: 'other_safety_concern', label: 'Other safety concern' },
];

export function ReportContentScreen({
  post,
  onHide,
  onMuteClick,
  onBlockClick,
  onClose,
}: {
  post: PostItem;
  onHide: () => void;
  onMuteClick: () => void;
  onBlockClick: () => void;
  onClose: () => void;
}) {
  const pushToast = useAppStore((s) => s.pushToast);

  const [step, setStep] = useState<'form' | 'done'>('form');
  const [targetType, setTargetType] = useState<'post' | 'account'>('post');
  const [reason, setReason] = useState<ReportReason>('spam_or_manipulation');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await projectXService.submitReport(
        targetType,
        targetType === 'post' ? post.id : post.author.id,
        reason,
        details.trim(),
      );
      setStep('done');
    } catch {
      pushToast('error', 'Failed to submit report. Your notes were preserved — please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  if (step === 'done') {
    return (
      <div className="space-y-4">
        <div
          className="rounded-[20px] border p-5 text-center"
          style={{ backgroundColor: 'var(--studio-card)', borderColor: 'var(--studio-border)' }}
        >
          <CheckCircle2
            className="mx-auto h-10 w-10"
            style={{ color: 'var(--studio-accent)' }}
          />
          <h3 className="mt-3 text-[18px] font-semibold">Report submitted</h3>
          <p
            className="mt-1.5 text-[13px] leading-relaxed"
            style={{ color: 'var(--studio-ink-secondary)' }}
          >
            Thank you for letting us know. Your report has been submitted for review. Your identity is never shown to the reported creator.
          </p>
        </div>

        <div className="space-y-2">
          <div className="text-[12px] font-medium" style={{ color: 'var(--studio-ink-muted)' }}>
            Optional immediate safety actions
          </div>
          <div
            className="overflow-hidden rounded-[18px] border px-3.5"
            style={{ backgroundColor: 'var(--studio-card)', borderColor: 'var(--studio-border)' }}
          >
            <button
              type="button"
              onClick={onHide}
              className="flex min-h-[52px] w-full items-center gap-3 text-[14px] font-medium"
            >
              <EyeOff className="h-[19px] w-[19px]" />
              Hide this post
            </button>
            <button
              type="button"
              onClick={onMuteClick}
              className="flex min-h-[52px] w-full items-center gap-3 text-[14px] font-medium"
              style={{ borderTop: '1px solid var(--studio-divider)' }}
            >
              <VolumeX className="h-[19px] w-[19px]" />
              Mute @{post.author.username}
            </button>
            <button
              type="button"
              onClick={onBlockClick}
              className="flex min-h-[52px] w-full items-center gap-3 text-[14px] font-medium"
              style={{
                borderTop: '1px solid var(--studio-divider)',
                color: 'var(--studio-danger)',
              }}
            >
              <UserRoundX className="h-[19px] w-[19px]" />
              Block @{post.author.username}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[46px] w-full rounded-[14px] text-[14px] font-semibold"
          style={{ backgroundColor: 'var(--fc-share-bg)', color: 'var(--fc-share-ink)' }}
        >
          Done
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      {/* Step 1: Target */}
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="What to report">
        <button
          type="button"
          role="radio"
          aria-checked={targetType === 'post'}
          onClick={() => setTargetType('post')}
          className="min-h-[44px] rounded-[12px] border text-[13px] font-medium transition"
          style={{
            backgroundColor: targetType === 'post' ? 'var(--studio-ink)' : 'var(--studio-card)',
            borderColor: targetType === 'post' ? 'var(--studio-ink)' : 'var(--studio-border)',
            color: targetType === 'post' ? 'var(--studio-sheet)' : 'var(--studio-ink)',
          }}
        >
          This post
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={targetType === 'account'}
          onClick={() => setTargetType('account')}
          className="min-h-[44px] rounded-[12px] border text-[13px] font-medium transition"
          style={{
            backgroundColor: targetType === 'account' ? 'var(--studio-ink)' : 'var(--studio-card)',
            borderColor: targetType === 'account' ? 'var(--studio-ink)' : 'var(--studio-border)',
            color: targetType === 'account' ? 'var(--studio-sheet)' : 'var(--studio-ink)',
          }}
        >
          @{post.author.username}
        </button>
      </div>

      {/* Step 2: Reason */}
      <div className="space-y-1.5">
        <label
          htmlFor="fc-report-reason"
          className="block text-[13px] font-medium"
          style={{ color: 'var(--studio-ink)' }}
        >
          Reason
        </label>
        <select
          id="fc-report-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value as ReportReason)}
          className="min-h-[46px] w-full rounded-[14px] border px-3 text-[14px]"
          style={{
            backgroundColor: 'var(--studio-card)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink)',
          }}
        >
          {REASONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      {/* Step 3: Optional details */}
      <div className="space-y-1.5">
        <label
          htmlFor="fc-report-details"
          className="block text-[13px] font-medium"
          style={{ color: 'var(--studio-ink)' }}
        >
          Additional details (optional)
        </label>
        <textarea
          id="fc-report-details"
          rows={3}
          maxLength={600}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Add any context that helps our Trust & Safety team review this…"
          className="w-full rounded-[14px] border p-3 text-[13px]"
          style={{
            backgroundColor: 'var(--studio-card)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink)',
          }}
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="min-h-[46px] w-full rounded-[14px] text-[14px] font-semibold text-white transition active:scale-[0.98] disabled:opacity-60"
        style={{ backgroundColor: '#c62838' }}
      >
        {submitting ? 'Submitting report…' : 'Submit report'}
      </button>
    </form>
  );
}
