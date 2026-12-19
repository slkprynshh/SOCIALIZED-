import { useState } from 'react';
import type { ReportReason } from '@/contracts';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Primitives';

const REPORT_REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'harassment_or_hate', label: 'Harassment, bullying, or hate speech' },
  { value: 'non_consensual_or_privacy', label: 'Non-consensual content or privacy violation' },
  { value: 'underage_or_child_safety', label: 'Suspected underage (under 18) or safety risk' },
  { value: 'spam_or_manipulation', label: 'Spam or deceptive engagement manipulation' },
  { value: 'copyright_infringement', label: 'Copyright or IP infringement' },
  { value: 'misleading_or_harmful', label: 'Misleading or harmful content' },
];

export function ReportModal({
  open,
  onClose,
  targetType,
  targetId,
  targetLabel,
}: {
  open: boolean;
  onClose: () => void;
  targetType: 'post' | 'account';
  targetId: string;
  targetLabel: string;
}) {
  const [reason, setReason] = useState<ReportReason>('harassment_or_hate');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const pushToast = useAppStore((s) => s.pushToast);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await projectXService.submitReport(targetType, targetId, reason, details);
      pushToast('success', 'Report submitted to the Trust & Safety moderation queue.');
      setDetails('');
      onClose();
    } catch {
      pushToast('error', 'Failed to submit report. Please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Report ${targetLabel}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-[var(--text-secondary)]">
          Reports are reviewed by Trust & Safety. Under India IT Rules, grievance escalations are also available in Settings & Safety.
        </p>
        <div>
          <label htmlFor="report-reason" className="mb-1 block text-sm font-medium">
            Reason
          </label>
          <select
            id="report-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value as ReportReason)}
            className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
          >
            {REPORT_REASONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="report-details" className="mb-1 block text-sm font-medium">
            Additional context (optional)
          </label>
          <textarea
            id="report-details"
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Describe what happened..."
            className="w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm"
          />
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={submitting}>
            Submit report
          </Button>
        </div>
      </form>
    </Modal>
  );
}
