import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, UserCheck, UserPlus } from 'lucide-react';
import { Card } from '@/components/ui/Primitives';

interface SuggestedPerson {
  id: string;
  name: string;
  initials: string;
  avatarBg: string;
  handle: string;
  reason: string;
  connected: boolean;
}

const INITIAL_PEOPLE: SuggestedPerson[] = [
  {
    id: 'person-1',
    name: 'Aarav Mehta',
    initials: 'AM',
    avatarBg: 'bg-[#8F3A1D] text-white',
    handle: '@aarav.walks',
    reason: 'Shares street photography in Bengaluru',
    connected: false,
  },
  {
    id: 'person-2',
    name: 'Kavya Nair',
    initials: 'KN',
    avatarBg: 'bg-[#1D5C4B] text-white',
    handle: '@kavya.craft',
    reason: 'Followed by people in Indian Handloom & Craft',
    connected: false,
  },
  {
    id: 'person-3',
    name: 'Rohan Verma',
    initials: 'RV',
    avatarBg: 'bg-[#2C3E50] text-white',
    handle: '@rohan.frames',
    reason: 'Active in Weekend Street Photography',
    connected: false,
  },
];

export function ConnectPage() {
  const [people, setPeople] = useState<SuggestedPerson[]>(INITIAL_PEOPLE);
  const [messagePolicy, setMessagePolicy] = useState<'connections' | 'nobody'>('connections');

  const toggleConnect = (id: string) => {
    setPeople((prev) =>
      prev.map((p) => (p.id === id ? { ...p, connected: !p.connected } : p)),
    );
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
          Connect
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Manage who can reach you and discover people with shared interests.
        </p>
      </header>

      {/* Communication Preferences */}
      <Card className="space-y-3.5 p-5">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[var(--text-primary)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Communication Preferences
          </h2>
        </div>

        <div
          role="radiogroup"
          aria-label="Who can send you connection requests or messages"
          className="inline-flex w-full max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={messagePolicy === 'connections'}
            onClick={() => setMessagePolicy('connections')}
            className={`min-h-[38px] flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
              messagePolicy === 'connections'
                ? 'bg-[var(--accent-fill)] text-[var(--accent-fill-ink)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Connections only
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={messagePolicy === 'nobody'}
            onClick={() => setMessagePolicy('nobody')}
            className={`min-h-[38px] flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
              messagePolicy === 'nobody'
                ? 'bg-[var(--accent-fill)] text-[var(--accent-fill-ink)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Nobody (Private)
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          {messagePolicy === 'connections'
            ? 'Only people you follow or have approved can send you direct messages and connection requests.'
            : 'All incoming connection requests and direct messages are paused. Existing connections are unaffected.'}
        </p>
      </Card>

      {/* People you may want to follow */}
      <section aria-label="People you may want to follow" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            People you may want to follow
          </h2>
          <Link
            to="/discover"
            className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            See all
          </Link>
        </div>

        <div className="space-y-3">
          {people.map((person) => (
            <Card key={person.id} className="flex items-center justify-between gap-4 p-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <div
                  aria-hidden="true"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${person.avatarBg}`}
                >
                  {person.initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {person.name}
                  </p>
                  <p className="truncate text-xs text-[var(--text-muted)]">{person.handle}</p>
                  <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                    {person.reason}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => toggleConnect(person.id)}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors ${
                  person.connected
                    ? 'border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    : 'bg-[var(--accent-fill)] text-[var(--accent-fill-ink)] hover:bg-[var(--accent-fill-hover)]'
                }`}
              >
                {person.connected ? (
                  <>
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Requested
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Connect
                  </>
                )}
              </button>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
