import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Shield, UserPlus } from 'lucide-react';
import { formatRelativeTime } from '@/lib/format';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Avatar, Badge, Button, Card } from '@/components/ui/Primitives';
import { EmptyState, ErrorState } from '@/components/feedback/FeedbackStates';

export function NotificationsPage() {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const pushToast = useAppStore((s) => s.pushToast);
  const queryClient = useQueryClient();

  const notifQuery = useQuery({
    queryKey: ['notifications', activeUserId],
    queryFn: () => projectXService.getNotifications(),
  });

  async function handleMarkAllRead() {
    await projectXService.markAllNotificationsRead();
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    pushToast('info', 'All notifications marked as read');
  }

  async function handleFollowDecision(
    notificationId: string,
    actorId: string,
    decision: 'accept' | 'decline',
  ) {
    if (!activeUserId) return;
    await projectXService.respondFollowRequest(activeUserId, notificationId, actorId, decision);
    await queryClient.invalidateQueries();
    pushToast('success', decision === 'accept' ? 'Follow request accepted' : 'Request declined');
  }

  const items = notifQuery.data ?? [];
  const unreadCount = items.filter((n) => !n.read).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-editorial text-2xl font-semibold">Notifications</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Authentic activity updates — zero manufactured urgency.
          </p>
        </div>
        {unreadCount > 0 ? (
          <Button variant="secondary" size="sm" onClick={handleMarkAllRead}>
            <CheckCheck className="h-4 w-4" />
            Mark all read ({unreadCount})
          </Button>
        ) : null}
      </div>

      {notifQuery.isLoading ? (
        <Card className="p-6 text-sm text-[var(--text-muted)]">Loading notifications...</Card>
      ) : notifQuery.isError ? (
        <ErrorState
          title="Could not load notifications"
          message="Please retry shortly."
          onRetry={() => notifQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          description="Likes, comments, follow requests, and account safety updates appear here."
        />
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => (
            <li key={item.id}>
              <Card
                className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                  !item.read ? 'border-[var(--accent-primary)]/40 bg-[var(--accent-primary-subtle)]/30' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  {item.actor ? (
                    <Link to={`/u/${item.actor.username}`}>
                      <Avatar src={item.actor.avatarUrl} name={item.actor.displayName} />
                    </Link>
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--accent-secondary)]">
                      {item.type === 'safety_update' ? (
                        <Shield className="h-5 w-5" />
                      ) : (
                        <Bell className="h-5 w-5" />
                      )}
                    </div>
                  )}

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm text-[var(--text-primary)]">{item.summary}</p>
                      {!item.read ? <Badge tone="accent">Unread</Badge> : null}
                    </div>
                    <time dateTime={item.createdAt} className="block text-xs text-[var(--text-muted)]">
                      {formatRelativeTime(item.createdAt)}
                    </time>
                  </div>
                </div>

                {item.type === 'follow_request' && item.actionableFollowRequestId && item.actor ? (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleFollowDecision(item.id, item.actor!.id, 'accept')}
                    >
                      <UserPlus className="h-4 w-4" />
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleFollowDecision(item.id, item.actor!.id, 'decline')}
                    >
                      Decline
                    </Button>
                  </div>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
