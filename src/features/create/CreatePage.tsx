import { Card } from '@/components/ui/Primitives';
import { CreateComposer } from './CreateComposer';

export function CreatePage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-editorial text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Create
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Category-first upload · Original proportions preserved · Zero auto-beautification.
        </p>
      </div>

      <Card className="rounded-2xl p-5 sm:p-6">
        <CreateComposer showDrafts />
      </Card>
    </div>
  );
}
