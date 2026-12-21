import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Trash2 } from 'lucide-react';
import { formatRelativeTime } from '@/lib/format';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';

export function ManageCommentsScreen({ postId }: { postId: string }) {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const pushToast = useAppStore((s) => s.pushToast);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const commentsQuery = useQuery({
    queryKey: ['comments', postId],
    queryFn: ({ signal }) => projectXService.getComments(postId, signal),
  });

  const q = search.trim().toLowerCase();
  const filtered = (commentsQuery.data ?? []).filter(
    (c) =>
      !q ||
      c.body.toLowerCase().includes(q) ||
      c.author.username.toLowerCase().includes(q),
  );

  async function handleDelete(commentId: string) {
    if (!activeUserId) return;
    setDeletingId(commentId);
    try {
      await projectXService.deleteComment(activeUserId, commentId);
      await queryClient.invalidateQueries({ queryKey: ['comments', postId] });
      await queryClient.invalidateQueries({ queryKey: ['feed'] });
      await queryClient.invalidateQueries({ queryKey: ['profile'] });
      await queryClient.invalidateQueries({ queryKey: ['motion'] });
      pushToast('info', 'Comment deleted');
    } catch {
      pushToast('error', 'Could not delete comment');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
          style={{ color: 'var(--studio-ink-muted)' }}
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search comments or usernames…"
          aria-label="Search comments"
          className="min-h-[44px] w-full rounded-[14px] border pl-9 pr-3 text-[13px] focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
          style={{
            backgroundColor: 'var(--studio-card)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink)',
          }}
        />
      </div>

      {commentsQuery.isLoading ? (
        <div className="space-y-2">
          <div className="shimmer-bg h-14 rounded-[14px]" />
          <div className="shimmer-bg h-14 rounded-[14px]" />
        </div>
      ) : filtered.length === 0 ? (
        <p
          className="rounded-[14px] border px-4 py-8 text-center text-[13px]"
          style={{
            backgroundColor: 'var(--studio-card)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink-muted)',
          }}
        >
          {q ? 'No matching comments found.' : 'No comments on this post yet.'}
        </p>
      ) : (
        <ul
          className="overflow-hidden rounded-[18px] border px-3"
          style={{
            backgroundColor: 'var(--studio-card)',
            borderColor: 'var(--studio-border)',
          }}
        >
          {filtered.map((cmt, idx) => (
            <li
              key={cmt.id}
              className="flex items-start justify-between gap-3 py-3"
              style={{
                borderTop: idx === 0 ? 'none' : '1px solid var(--studio-divider)',
              }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[12px]">
                  <span className="font-semibold" style={{ color: 'var(--studio-ink)' }}>
                    @{cmt.author.username}
                  </span>
                  <span style={{ color: 'var(--studio-ink-muted)' }}>
                    · {formatRelativeTime(cmt.createdAt)}
                  </span>
                </div>
                <p
                  className="mt-0.5 text-[13px] leading-snug"
                  style={{ color: 'var(--studio-ink-secondary)' }}
                >
                  {cmt.body}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Delete comment by @${cmt.author.username}`}
                disabled={deletingId === cmt.id}
                onClick={() => void handleDelete(cmt.id)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40"
                style={{ color: 'var(--studio-danger)' }}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
