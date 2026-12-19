import { useQuery } from '@tanstack/react-query';
import { BarChart3, Lock } from 'lucide-react';
import { formatCompactCount } from '@/lib/format';
import { t } from '@/lib/i18n';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Badge, Card } from '@/components/ui/Primitives';
import { ErrorState } from '@/components/feedback/FeedbackStates';

export function InsightsPage() {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const language = useAppStore((s) => s.language);

  const insightsQuery = useQuery({
    queryKey: ['creator-insights', activeUserId],
    queryFn: () => projectXService.getCreatorInsights(activeUserId!),
    enabled: Boolean(activeUserId),
  });

  if (insightsQuery.isLoading) {
    return <Card className="p-6 text-sm text-[var(--text-muted)]">Loading insights...</Card>;
  }

  if (insightsQuery.isError || !insightsQuery.data) {
    return (
      <ErrorState
        title="Insights unavailable"
        message="Sign in or retry to view qualified creator engagement metrics."
        onRetry={() => insightsQuery.refetch()}
      />
    );
  }

  const data = insightsQuery.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-editorial text-2xl font-semibold">Creator Insights</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Phase 5 qualified engagement metrics ({data.periodLabel}).
          </p>
        </div>
        <Badge tone="neutral">
          <BarChart3 className="h-3.5 w-3.5" /> Non-monetary analytics
        </Badge>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-[var(--text-muted)]">Qualified Views</div>
          <div className="mt-1 text-2xl font-semibold">
            {formatCompactCount(data.qualifiedViews)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--text-muted)]">Genuine Interactions</div>
          <div className="mt-1 text-2xl font-semibold">
            {formatCompactCount(data.genuineInteractions)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--text-muted)]">Saves</div>
          <div className="mt-1 text-2xl font-semibold">{formatCompactCount(data.savesCount)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[var(--text-muted)]">Avg Watch Completion</div>
          <div className="mt-1 text-2xl font-semibold">
            {data.avgWatchCompletionPct === null ? '—' : `${data.avgWatchCompletionPct}%`}
          </div>
        </Card>
      </div>

      {data.dataStatus === 'insufficient_data' ? (
        <p className="text-xs text-[var(--text-muted)]">
          Watch completion and net follower growth require persisted event telemetry and will appear once sufficient real data is collected.
        </p>
      ) : null}

      <Card className="border-[var(--border-strong)] bg-[var(--bg-subtle)] p-5">
        <div className="flex items-start gap-3">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text-secondary)]" />
          <div>
            <h2 className="text-sm font-semibold">{t(language, 'phase6LockedTitle')}</h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              {t(language, 'phase6LockedBody')}
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
