import { Link } from 'react-router-dom';
import { Archive, Ban, Edit3, Flag, Lock, MapPin, Settings, Share2, VolumeX } from 'lucide-react';
import type { RelationshipState, UserProfile } from '@/contracts';
import { INTEREST_LABELS, formatCompactCount } from '@/lib/format';
import { Avatar, Badge, Button } from '@/components/ui/Primitives';

export function ProfileHeader({
  profile,
  relationship,
  postsCount,
  isOwner,
  onEdit,
  onFollowToggle,
  onMuteToggle,
  onBlockToggle,
  onReport,
  onShare,
  onOpenArchive,
}: {
  profile: UserProfile;
  relationship: RelationshipState;
  postsCount: number;
  isOwner: boolean;
  onEdit: () => void;
  onFollowToggle: () => void;
  onMuteToggle: () => void;
  onBlockToggle: () => void;
  onReport: () => void;
  onShare: () => void;
  onOpenArchive?: () => void;
}) {
  return (
    <section aria-label="Profile header" className="space-y-5 pb-2">
      {/* Top Row: Large Avatar + Editorial Identity */}
      <div className="flex flex-col items-center text-center sm:flex-row sm:items-start sm:text-left sm:gap-6">
        <div className="mb-3 rounded-full border border-[var(--accent-primary)]/40 p-1 sm:mb-0">
          <Avatar src={profile.avatarUrl} name={profile.displayName} size="lg" />
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
              {profile.displayName}
            </h1>
            {profile.privacy === 'private' ? (
              <Badge tone="neutral">
                <Lock className="h-3 w-3" /> Private
              </Badge>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 text-[13px] text-[var(--text-muted)] sm:justify-start">
            <span>@{profile.username}</span>
            {profile.city ? (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {profile.city}
                </span>
              </>
            ) : null}
          </div>

          {profile.bio ? (
            <p className="mx-auto max-w-md text-[14px] leading-relaxed text-[var(--text-secondary)] sm:mx-0">
              {profile.bio}
            </p>
          ) : null}

          {/* Subtle Inline Portfolio Stats */}
          <dl className="flex items-center justify-center gap-5 pt-1 text-[13px] sm:justify-start">
            <div className="flex items-baseline gap-1.5">
              <dd className="font-semibold text-[var(--text-primary)]">
                {formatCompactCount(postsCount)}
              </dd>
              <dt className="text-[var(--text-muted)]">posts</dt>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dd className="font-semibold text-[var(--text-primary)]">
                {formatCompactCount(profile.followersCount)}
              </dd>
              <dt className="text-[var(--text-muted)]">followers</dt>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dd className="font-semibold text-[var(--text-primary)]">
                {formatCompactCount(profile.followingCount)}
              </dd>
              <dt className="text-[var(--text-muted)]">following</dt>
            </div>
          </dl>
        </div>
      </div>

      {/* Interests */}
      {profile.interests.length > 0 ? (
        <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">
          {profile.interests.map((interest) => (
            <span
              key={interest}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
            >
              {INTEREST_LABELS[interest]}
            </span>
          ))}
        </div>
      ) : null}

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
        {isOwner ? (
          <>
            <Button variant="secondary" size="sm" onClick={onEdit} className="rounded-full px-5">
              <Edit3 className="h-4 w-4" />
              Edit profile
            </Button>
            {onOpenArchive ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={onOpenArchive}
                className="rounded-full"
                aria-label="Archived posts"
              >
                <Archive className="h-4 w-4" />
                Archive
              </Button>
            ) : null}
            <Link to="/settings">
              <Button variant="ghost" size="sm" className="rounded-full" aria-label="Settings">
                <Settings className="h-4 w-4" />
                Settings
              </Button>
            </Link>
          </>
        ) : (
          <>
            <Button
              variant={relationship.isFollowing ? 'secondary' : 'primary'}
              size="sm"
              disabled={relationship.isBlocked}
              onClick={onFollowToggle}
              className="rounded-full px-5"
            >
              {relationship.isFollowing
                ? 'Following'
                : relationship.hasPendingFollowRequest
                  ? 'Requested'
                  : 'Follow'}
            </Button>
            <Button variant="ghost" size="sm" onClick={onMuteToggle} aria-label="Mute user" className="rounded-full">
              <VolumeX className="h-4 w-4" />
              {relationship.isMuted ? 'Unmute' : 'Mute'}
            </Button>
            <Button variant="ghost" size="sm" onClick={onBlockToggle} aria-label="Block user" className="rounded-full">
              <Ban className="h-4 w-4" />
              {relationship.isBlocked ? 'Unblock' : 'Block'}
            </Button>
            <Button variant="ghost" size="sm" onClick={onReport} aria-label="Report account" className="rounded-full">
              <Flag className="h-4 w-4" />
            </Button>
          </>
        )}
        <Button variant="ghost" size="sm" onClick={onShare} aria-label="Share profile" className="rounded-full">
          <Share2 className="h-4 w-4" />
        </Button>
      </div>
    </section>
  );
}
