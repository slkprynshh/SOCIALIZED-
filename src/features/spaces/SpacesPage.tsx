import { useState } from 'react';
import { ShieldCheck, Users, CheckCircle2 } from 'lucide-react';
import { Card, Button } from '@/components/ui/Primitives';

interface SpaceItem {
  id: string;
  name: string;
  description: string;
  members: number;
  rules: string[];
  role: 'Member' | 'Guest';
}

const INITIAL_SPACES: SpaceItem[] = [
  {
    id: 'space-bengaluru-walks',
    name: 'Bengaluru Morning Walks',
    description: 'Neighborhood photography, filter-free street scenes, and quiet coffee spots.',
    members: 1420,
    rules: ['18+ adults only', 'No beauty filters or face/body edits', 'Respect private property'],
    role: 'Guest',
  },
  {
    id: 'space-handloom-craft',
    name: 'Indian Handloom & Craft',
    description: 'Everyday textiles, sustainable wardrobes, and regional craft stories.',
    members: 890,
    rules: ['Credit artisans when known', 'No spam or affiliate drops', 'Constructive critique only'],
    role: 'Guest',
  },
];

export function SpacesPage() {
  const [spaces, setSpaces] = useState<SpaceItem[]>(INITIAL_SPACES);

  const toggleJoin = (id: string) => {
    setSpaces((prev) =>
      prev.map((space) =>
        space.id === id
          ? {
              ...space,
              role: space.role === 'Member' ? 'Guest' : 'Member',
              members: space.role === 'Member' ? space.members - 1 : space.members + 1,
            }
          : space,
      ),
    );
  };

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">Spaces</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Topic-focused communities with transparent rules and human-led moderation.
        </p>
      </header>

      <div className="space-y-4">
        {spaces.map((space) => {
          const isMember = space.role === 'Member';
          return (
            <Card key={space.id} className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-[var(--text-primary)]">
                      {space.name}
                    </h2>
                    {isMember ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-primary-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-primary)]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Member
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm text-[var(--text-secondary)]">{space.description}</p>
                  <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <Users className="h-3.5 w-3.5" />
                    {space.members.toLocaleString()} members
                  </p>
                </div>

                <Button
                  variant={isMember ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => toggleJoin(space.id)}
                >
                  {isMember ? 'Leave' : 'Join Space'}
                </Button>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Community Rules
                </p>
                <ul className="list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                  {space.rules.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
