import { useState } from 'react';
import { Lock, UserCheck, UserPlus } from 'lucide-react';
import { Card, Button } from '@/components/ui/Primitives';

interface SuggestedPerson {
  id: string;
  name: string;
  handle: string;
  reason: string;
  connected: boolean;
}

const INITIAL_PEOPLE: SuggestedPerson[] = [
  {
    id: 'person-1',
    name: 'Aarav Mehta',
    handle: '@aarav.walks',
    reason: 'Shares street photography in Bengaluru',
    connected: false,
  },
  {
    id: 'person-2',
    name: 'Kavya Nair',
    handle: '@kavya.craft',
    reason: 'Followed by people in Indian Handloom & Craft',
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
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">Connect</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Manage your connections and who can reach you.
        </p>
      </header>

      <Card className="space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[var(--text-primary)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Communication Preferences
          </h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Control who can send you direct connection requests or messages.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={messagePolicy === 'connections' ? 'primary' : 'secondary'}
            onClick={() => setMessagePolicy('connections')}
          >
            Connections only
          </Button>
          <Button
            size="sm"
            variant={messagePolicy === 'nobody' ? 'primary' : 'secondary'}
            onClick={() => setMessagePolicy('nobody')}
          >
            Nobody (Private)
          </Button>
        </div>
      </Card>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          People you may want to follow
        </h2>
        {people.map((person) => (
          <Card key={person.id} className="flex items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {person.name}
              </p>
              <p className="truncate text-xs text-[var(--text-muted)]">{person.handle}</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{person.reason}</p>
            </div>
            <Button
              size="sm"
              variant={person.connected ? 'secondary' : 'primary'}
              onClick={() => toggleConnect(person.id)}
            >
              {person.connected ? (
                <>
                  <UserCheck className="mr-1.5 h-3.5 w-3.5" />
                  Requested
                </>
              ) : (
                <>
                  <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                  Connect
                </>
              )}
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}
