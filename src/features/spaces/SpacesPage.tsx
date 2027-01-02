import { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Bookmark,
  Calendar,
  ExternalLink,
  MapPin,
  Plus,
  Radio,
  Search,
  Users,
} from 'lucide-react';
import { Button, Card } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';

type SpacesTab = 'for-you' | 'live' | 'upcoming' | 'my-spaces' | 'events';

interface SpaceItem {
  id: string;
  title: string;
  host: string;
  topic: string;
  description: string;
  coverUrl: string;
  listeners: number;
  status: 'live' | 'upcoming';
  scheduledFor?: string;
  joined: boolean;
  reminded: boolean;
}

interface EventItem {
  id: string;
  title: string;
  artist: string;
  venue: string;
  city: string;
  dateLabel: string;
  category: string;
  imageUrl: string;
  provider: string;
  bookingUrl: string;
  saved: boolean;
  interested: boolean;
  interestedCount: number;
}

const CATEGORIES = [
  'Technology',
  'Music',
  'Movies',
  'Gaming',
  'Sports',
  'Business',
  'Lifestyle',
  'Education',
  'Travel',
  'Art',
] as const;

const INITIAL_SPACES: SpaceItem[] = [
  {
    id: 'space-ai-future',
    title: 'The Future of AI',
    host: '@aarav_mehta',
    topic: 'Technology',
    description: 'Practical AI tools, privacy-first design, and what builders in India are shipping.',
    coverUrl: '/images/people-bengaluru-coffee-800w.webp',
    listeners: 148,
    status: 'live',
    joined: false,
    reminded: false,
  },
  {
    id: 'space-music-talk',
    title: "Let's Talk Music",
    host: '@ananya_rao',
    topic: 'Music',
    description: 'Indie releases, live acoustics, and favorite concert memories.',
    coverUrl: '/images/malleswaram-morning-800w.webp',
    listeners: 92,
    status: 'live',
    joined: false,
    reminded: false,
  },
  {
    id: 'space-startup-convos',
    title: 'Startup Conversations',
    host: '@kabir_kapoor',
    topic: 'Business',
    description: 'Bootstrapping, early user feedback, and sustainable unit economics.',
    coverUrl: '/images/ahmedabad-pol-dusk-800w.webp',
    listeners: 64,
    status: 'upcoming',
    scheduledFor: 'Tomorrow · 7:30 PM IST',
    joined: false,
    reminded: false,
  },
  {
    id: 'space-mindful-living',
    title: 'Mindful Living',
    host: '@meera_joshi',
    topic: 'Lifestyle',
    description: 'Slow mornings, digital boundaries, and creative routines.',
    coverUrl: '/images/chand-baori-dawn-800w.webp',
    listeners: 41,
    status: 'upcoming',
    scheduledFor: 'Sat · 10:00 AM IST',
    joined: false,
    reminded: false,
  },
];

const INITIAL_EVENTS: EventItem[] = [
  {
    id: 'evt-1',
    title: 'Indie Acoustic Night',
    artist: 'The Bengaluru Collective',
    venue: 'Indiranagar Rooftop',
    city: 'Bengaluru',
    dateLabel: 'Sat, 18 Jan · 7:00 PM',
    category: 'Concerts',
    imageUrl: '/images/malleswaram-morning-800w.webp',
    provider: 'BookMyShow',
    bookingUrl: 'https://in.bookmyshow.com',
    saved: false,
    interested: false,
    interestedCount: 84,
  },
  {
    id: 'evt-2',
    title: 'Heritage Stepwell Walk',
    artist: 'Jaipur Architecture Guild',
    venue: 'Chand Baori',
    city: 'Jaipur',
    dateLabel: 'Sun, 19 Jan · 6:30 AM',
    category: 'Cultural events',
    imageUrl: '/images/chand-baori-dawn-800w.webp',
    provider: 'BookMyShow',
    bookingUrl: 'https://in.bookmyshow.com',
    saved: false,
    interested: false,
    interestedCount: 52,
  },
];

interface SpaceJoinButtonProps {
  isJoined: boolean;
  onToggle: () => void;
  variant?: 'primary' | 'secondary';
}

function SpaceJoinButton({ isJoined, onToggle, variant = 'primary' }: SpaceJoinButtonProps) {
  if (isJoined) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="group inline-flex min-h-[34px] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600"
      >
        <span className="group-hover:hidden">Joined</span>
        <span className="hidden group-hover:inline">Leave</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      className={
        variant === 'secondary'
          ? 'inline-flex min-h-[34px] items-center justify-center rounded-full border border-neutral-300 bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-900 transition-colors hover:bg-neutral-100'
          : 'inline-flex min-h-[34px] items-center justify-center rounded-full bg-[var(--accent-fill)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-fill-ink)] transition-colors hover:bg-[var(--accent-fill-hover)]'
      }
    >
      Join
    </button>
  );
}

export function SpacesPage() {
  const [activeTab, setActiveTab] = useState<SpacesTab>('for-you');
  const [search, setSearch] = useState('');
  const [selectedCity, setSelectedCity] = useState<string>('All');
  const [followedCategories, setFollowedCategories] = useState<string[]>(['Technology', 'Music']);
  const [spaces, setSpaces] = useState<SpaceItem[]>(INITIAL_SPACES);
  const [events, setEvents] = useState<EventItem[]>(INITIAL_EVENTS);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTopic, setNewTopic] = useState('Technology');
  const [newDesc, setNewDesc] = useState('');

  const q = search.trim().toLowerCase();

  const filteredSpaces = useMemo(() => {
    return spaces.filter((s) => {
      if (activeTab === 'live' && s.status !== 'live') return false;
      if (activeTab === 'upcoming' && s.status !== 'upcoming') return false;
      if (activeTab === 'my-spaces' && !s.joined) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.topic.toLowerCase().includes(q) ||
        s.host.toLowerCase().includes(q)
      );
    });
  }, [spaces, activeTab, q]);

  const filteredEvents = useMemo(() => {
    return events.filter((e) => {
      if (selectedCity !== 'All' && e.city !== selectedCity) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.artist.toLowerCase().includes(q) ||
        e.city.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
      );
    });
  }, [events, selectedCity, q]);

  const toggleJoinSpace = (id: string) => {
    setSpaces((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              joined: !s.joined,
              listeners: s.joined ? Math.max(0, s.listeners - 1) : s.listeners + 1,
            }
          : s,
      ),
    );
  };

  const toggleReminder = (id: string) => {
    setSpaces((prev) => prev.map((s) => (s.id === id ? { ...s, reminded: !s.reminded } : s)));
  };

  const toggleCategory = (cat: string) => {
    setFollowedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const toggleSaveEvent = (id: string) => {
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, saved: !e.saved } : e)));
  };

  const toggleInterestEvent = (id: string) => {
    setEvents((prev) =>
      prev.map((e) =>
        e.id === id
          ? {
              ...e,
              interested: !e.interested,
              interestedCount: e.interested ? e.interestedCount - 1 : e.interestedCount + 1,
            }
          : e,
      ),
    );
  };

  const handleCreateSpace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const created: SpaceItem = {
      id: `space-${Date.now()}`,
      title: newTitle.trim(),
      host: '@you',
      topic: newTopic,
      description: newDesc.trim() || 'Open community conversation.',
      coverUrl: '/images/people-bengaluru-coffee-800w.webp',
      listeners: 1,
      status: 'live',
      joined: true,
      reminded: false,
    };
    setSpaces((prev) => [created, ...prev]);
    setNewTitle('');
    setNewDesc('');
    setCreateOpen(false);
    setActiveTab('live');
  };

  const trendingSpaces = useMemo(() => {
    return spaces
      .filter((s) => s.listeners > 0)
      .sort((a, b) => b.listeners - a.listeners)
      .slice(0, 4);
  }, [spaces]);

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-6">
      {/* Header & Search */}
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
            Spaces
          </h1>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1 h-4 w-4" />
            Create Space
          </Button>
        </div>

        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search spaces, topics, events, or cities..."
            aria-label="Search Spaces and Events"
            className="min-h-[42px] w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>
      </header>

      {/* Minimal Hero */}
      <Card className="space-y-3 p-5">
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Discover your next conversation.
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Join interesting conversations, explore communities and discover experiences around you.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setActiveTab('events')}>
            Explore Events
          </Button>
        </div>
      </Card>

      {/* Primary Tabs */}
      <div
        role="tablist"
        aria-label="Spaces sections"
        className="horizontal-track no-scrollbar flex items-center gap-5 overflow-x-auto border-b border-[var(--border-subtle)]"
      >
        {(
          [
            { id: 'for-you', label: 'For You' },
            { id: 'live', label: 'Live' },
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'my-spaces', label: 'My Spaces' },
            { id: 'events', label: 'Events' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] shrink-0 whitespace-nowrap border-b-2 text-sm transition-colors ${
                active
                  ? 'border-[var(--text-primary)] font-semibold text-[var(--text-primary)]'
                  : 'border-transparent font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Discover Communities (Horizontal Categories) */}
      <section aria-label="Discover Communities" className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Discover Communities
        </h3>
        <div className="horizontal-track no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => {
            const followed = followedCategories.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCategory(cat)}
                className={`min-h-[34px] shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                  followed
                    ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverse)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      {/* Spaces Feed (For You / Live / Upcoming / My Spaces) */}
      {activeTab !== 'events' ? (
        <section aria-label="Spaces list" className="space-y-4">
          {filteredSpaces.length === 0 ? (
            <Card className="p-6 text-center text-sm text-[var(--text-muted)]">
              No spaces match this filter yet.
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filteredSpaces.map((space) => (
                <Card key={space.id} className="overflow-hidden">
                  <div className="relative aspect-[16/9] w-full bg-[var(--bg-subtle)]">
                    <img
                      src={space.coverUrl}
                      alt={space.title}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    {space.status === 'live' ? (
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#CF222E] px-2.5 py-0.5 text-xs font-semibold text-white">
                        <Radio className="h-3 w-3" />
                        LIVE
                      </span>
                    ) : (
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-medium text-white">
                        <Calendar className="h-3 w-3" />
                        {space.scheduledFor}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[var(--text-muted)]">
                          {space.topic} · {space.host}
                        </p>
                        <h4 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {space.title}
                        </h4>
                      </div>
                    </div>

                    <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {space.description}
                    </p>

                    <div className="flex items-center justify-between pt-1">
                      <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                        <Users className="h-3.5 w-3.5" />
                        {space.listeners} {space.status === 'live' ? 'listening' : 'interested'}
                      </span>

                      {space.status === 'live' ? (
                        <SpaceJoinButton
                          isJoined={space.joined}
                          onToggle={() => toggleJoinSpace(space.id)}
                          variant="primary"
                        />
                      ) : (
                        <Button
                          size="sm"
                          variant={space.reminded ? 'secondary' : 'primary'}
                          onClick={() => toggleReminder(space.id)}
                        >
                          {space.reminded ? (
                            <>
                              <BellRing className="mr-1 h-3.5 w-3.5" />
                              Reminder set
                            </>
                          ) : (
                            <>
                              <Bell className="mr-1 h-3.5 w-3.5" />
                              Remind me
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Events Discovery Section */}
      {(activeTab === 'for-you' || activeTab === 'events') && (
        <section aria-label="Events Discovery" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Discover Events
            </h3>
            <div className="flex items-center gap-2">
              {activeTab === 'for-you' ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('events')}
                  className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  See all
                </button>
              ) : null}
              <div className="flex items-center gap-1.5">
              {['All', 'Bengaluru', 'Jaipur'].map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => setSelectedCity(city)}
                  className={`rounded-full border px-2.5 py-1 text-xs ${
                    selectedCity === city
                      ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverse)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  {city}
                </button>
              ))}
            </div>
          </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {filteredEvents.map((evt) => (
              <Card key={evt.id} className="overflow-hidden">
                <div className="relative aspect-[4/3] w-full bg-[var(--bg-subtle)]">
                  <img
                    src={evt.imageUrl}
                    alt={evt.title}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label={evt.saved ? 'Remove saved event' : 'Save event'}
                    onClick={() => toggleSaveEvent(evt.id)}
                    className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white"
                  >
                    <Bookmark className={`h-4 w-4 ${evt.saved ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <div className="space-y-2 p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                    {evt.dateLabel} · {evt.provider}
                  </p>
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">{evt.title}</h4>
                  <p className="text-xs text-[var(--text-secondary)]">{evt.artist}</p>
                  <p className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
                    <MapPin className="h-3.5 w-3.5" />
                    {evt.venue}, {evt.city}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <Button
                      size="sm"
                      variant={evt.interested ? 'secondary' : 'ghost'}
                      onClick={() => toggleInterestEvent(evt.id)}
                    >
                      {evt.interested ? 'Interested' : 'Mark Interested'} ({evt.interestedCount})
                    </Button>

                    <a
                      href={evt.bookingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[var(--accent-fill)] px-3.5 text-xs font-semibold text-[var(--accent-fill-ink)]"
                    >
                      Book Tickets
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Right Contextual Sidebar */}
      <aside aria-label="Spaces highlights" className="space-y-6 lg:sticky lg:top-6">
        <Card className="space-y-3 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Trending Spaces
          </h3>
          {trendingSpaces.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No active spaces right now.</p>
          ) : (
            <div className="space-y-3">
              {trendingSpaces.map((space) => (
                <div key={space.id} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img
                      src={space.coverUrl}
                      alt={space.title}
                      className="h-9 w-9 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {space.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {space.listeners} {space.status === 'live' ? 'listening' : 'interested'}
                      </p>
                    </div>
                  </div>
                  <SpaceJoinButton
                    isJoined={space.joined}
                    onToggle={() => toggleJoinSpace(space.id)}
                    variant="secondary"
                  />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Upcoming Events
          </h3>
          <div className="space-y-3">
            {events.map((evt) => (
              <div key={evt.id} className="flex items-center gap-2.5">
                <img
                  src={evt.imageUrl}
                  alt={evt.title}
                  className="h-10 w-10 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {evt.title}
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {evt.city} · {evt.dateLabel}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Suggested Communities
          </h3>
          <div className="space-y-2.5">
            {CATEGORIES.slice(0, 4).map((cat) => {
              const followed = followedCategories.includes(cat);
              return (
                <div key={cat} className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-primary)]">{cat}</span>
                  <Button
                    size="sm"
                    variant={followed ? 'secondary' : 'ghost'}
                    onClick={() => toggleCategory(cat)}
                  >
                    {followed ? 'Following' : 'Follow'}
                  </Button>
                </div>
              );
            })}
          </div>
        </Card>
      </aside>
      </div>

      {/* Create Space Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create a Space"
      >
        <form onSubmit={handleCreateSpace} className="space-y-3">
          <div>
            <label htmlFor="space-title" className="mb-1 block text-xs font-medium">
              Space title
            </label>
            <input
              id="space-title"
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Weekend Street Photography"
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="space-topic" className="mb-1 block text-xs font-medium">
              Topic
            </label>
            <select
              id="space-topic"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="space-desc" className="mb-1 block text-xs font-medium">
              Description
            </label>
            <textarea
              id="space-desc"
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="What will people talk about?"
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Start Space
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
