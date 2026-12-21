import { useQuery } from '@tanstack/react-query';
import { formatCompactCount } from '@/lib/format';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';

function MetricTile({ label, value }: { label: string; value: number | string | null }) {
  const display =
    value === null ? '—' : typeof value === 'number' ? formatCompactCount(value) : value;
  return (
    <div
      className="rounded-[14px] border p-3.5"
      style={{
        backgroundColor: 'var(--studio-card)',
        borderColor: 'var(--studio-border)',
      }}
    >
      <div
        className="text-[20px] font-semibold tabular-nums leading-tight"
        style={{ color: value === null ? 'var(--studio-ink-muted)' : 'var(--studio-ink)' }}
      >
        {display}
      </div>
      <div className="mt-1 text-[12px]" style={{ color: 'var(--studio-ink-secondary)' }}>
        {label}
      </div>
    </div>
  );
}

export default function PostInsightsScreen({ postId }: { postId: string }) {
  const activeUserId = useAppStore((s) => s.activeUserId);

  const insightsQuery = useQuery({
    queryKey: ['post-insights', postId],
    queryFn: () => projectXService.getPostInsights(activeUserId!, postId),
    enabled: Boolean(activeUserId),
  });

  if (insightsQuery.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-2.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="shimmer-bg h-20 rounded-[14px]" />
        ))}
      </div>
    );
  }

  const data = insightsQuery.data;
  if (!data) {
    return (
      <p className="py-6 text-center text-[13px]" style={{ color: 'var(--studio-ink-muted)' }}>
        Insights are currently unavailable for this post.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5">
        <MetricTile label="Views" value={data.views} />
        <MetricTile label="Unique viewers" value={data.uniqueViewers} />
        <MetricTile label="Likes" value={data.likes} />
        <MetricTile label="Comments" value={data.comments} />
        <MetricTile label="Shares" value={data.shares} />
        <MetricTile label="Saves" value={data.saves} />
        <MetricTile
          label="Avg. watch duration"
          value={data.avgWatchDurationSec !== null ? `${data.avgWatchDurationSec}s` : null}
        />
        <MetricTile
          label="Completion rate"
          value={data.completionRatePct !== null ? `${data.completionRatePct}%` : null}
        />
        <MetricTile label="Profile visits" value={data.profileVisits} />
        <MetricTile label="Followers gained" value={data.followersGained} />
      </div>

      <p
        className="rounded-[12px] border px-3.5 py-2.5 text-[12px] leading-relaxed"
        style={{
          backgroundColor: 'var(--studio-card)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink-secondary)',
        }}
      >
        Metrics marked <strong>—</strong> are not yet collected by the backend telemetry pipeline and are never estimated or fabricated.
      </p>
    </div>
  );
}
