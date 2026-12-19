import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  OnboardingProfileSchema,
  type InterestCategory,
  type OnboardingProfileInput,
} from '@/contracts';
import { INTEREST_LABELS } from '@/lib/format';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Button, Card } from '@/components/ui/Primitives';

const ALL_INTERESTS = Object.keys(INTEREST_LABELS) as InterestCategory[];

export function OnboardingPage() {
  const activeUserId = useAppStore((s) => s.activeUserId);
  const pushToast = useAppStore((s) => s.pushToast);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<OnboardingProfileInput>({
    resolver: zodResolver(OnboardingProfileSchema),
    defaultValues: {
      username: '',
      displayName: '',
      bio: '',
      city: '',
      privacy: 'public',
      interests: ['everyday-life', 'places-travel'],
    },
  });

  const selectedInterests = form.watch('interests');

  function toggleInterest(cat: InterestCategory) {
    const current = new Set(selectedInterests);
    if (current.has(cat)) current.delete(cat);
    else current.add(cat);
    form.setValue('interests', Array.from(current), { shouldValidate: true });
  }

  async function onSubmit(values: OnboardingProfileInput) {
    if (!activeUserId) {
      navigate('/auth');
      return;
    }
    setServerError(null);
    try {
      await projectXService.completeOnboarding(activeUserId, values);
      await queryClient.invalidateQueries();
      pushToast('success', 'Profile ready. Welcome to Project X!');
      navigate('/');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Failed to save profile');
    }
  }

  return (
    <div className="mx-auto max-w-lg py-6">
      <Card className="p-6">
        <h1 className="font-editorial text-2xl font-semibold">Set up your identity</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Choose how people find you and which authentic topics shape your initial discovery.
        </p>

        {serverError ? (
          <div
            role="alert"
            className="mt-4 rounded-[var(--radius-md)] bg-[var(--status-error-bg)] p-3 text-sm text-[var(--status-error)]"
          >
            {serverError}
          </div>
        ) : null}

        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="onb-username" className="mb-1 block text-sm font-medium">
                Username
              </label>
              <input
                id="onb-username"
                type="text"
                placeholder="priya_sharma"
                {...form.register('username')}
                className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
              {form.formState.errors.username ? (
                <p className="mt-1 text-xs text-[var(--status-error)]">
                  {form.formState.errors.username.message}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="onb-display" className="mb-1 block text-sm font-medium">
                Display name
              </label>
              <input
                id="onb-display"
                type="text"
                placeholder="Priya Sharma"
                {...form.register('displayName')}
                className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
              {form.formState.errors.displayName ? (
                <p className="mt-1 text-xs text-[var(--status-error)]">
                  {form.formState.errors.displayName.message}
                </p>
              ) : null}
            </div>
          </div>

          <div>
            <label htmlFor="onb-city" className="mb-1 block text-sm font-medium">
              City (optional)
            </label>
            <input
              id="onb-city"
              type="text"
              placeholder="Pune, Kochi, Jaipur..."
              {...form.register('city')}
              className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="onb-bio" className="mb-1 block text-sm font-medium">
              Bio
            </label>
            <textarea
              id="onb-bio"
              rows={2}
              placeholder="Share what you photograph, wear, or explore."
              {...form.register('bio')}
              className="w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm"
            />
          </div>

          <div>
            <span className="mb-2 block text-sm font-medium">Account privacy</span>
            <div className="grid grid-cols-2 gap-2">
              {(['public', 'private'] as const).map((privacy) => (
                <label
                  key={privacy}
                  className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm capitalize"
                >
                  <input
                    type="radio"
                    value={privacy}
                    {...form.register('privacy')}
                    className="accent-[var(--accent-primary)]"
                  />
                  <span>{privacy}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-sm font-medium">
              Interests (choose at least 2)
            </span>
            <div className="flex flex-wrap gap-2">
              {ALL_INTERESTS.map((cat) => {
                const active = selectedInterests.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleInterest(cat)}
                    className={`min-h-[40px] rounded-full border px-3.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-subtle)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {INTEREST_LABELS[cat]}
                  </button>
                );
              })}
            </div>
            {form.formState.errors.interests ? (
              <p className="mt-1 text-xs text-[var(--status-error)]">
                {form.formState.errors.interests.message}
              </p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
            Finish setup
          </Button>
        </form>
      </Card>
    </div>
  );
}
