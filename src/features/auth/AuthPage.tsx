import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Lock } from 'lucide-react';
import {
  SignInSchema,
  SignUpSchema,
  type SignInInput,
  type SignUpInput,
} from '@/contracts';
import { projectXService } from '@/services/projectXService';
import { useAppStore } from '@/stores/appStore';
import { Button, Card, Badge } from '@/components/ui/Primitives';

export function AuthPage() {
  const [mode, setMode] = useState<'sign-in' | 'sign-up' | 'recovery'>('sign-in');
  const [serverError, setServerError] = useState<string | null>(null);
  const [recoverySent, setRecoverySent] = useState(false);
  const [recoveryContact, setRecoveryContact] = useState('');

  const setSession = useAppStore((s) => s.setSession);
  const pushToast = useAppStore((s) => s.pushToast);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const signInForm = useForm<SignInInput>({
    resolver: zodResolver(SignInSchema),
    defaultValues: { identifier: 'aarav_mehta', password: 'password123' },
  });

  const signUpForm = useForm<SignUpInput>({
    resolver: zodResolver(SignUpSchema),
    defaultValues: {
      contact: '',
      password: '',
      dateOfBirth: '',
      ageAssuranceMethod: 'digilocker_token',
      dpdpConsent: true,
    },
  });

  async function handleSignIn(values: SignInInput) {
    setServerError(null);
    try {
      const res = await projectXService.signIn(values);
      setSession(res.token, res.user.id);
      await queryClient.invalidateQueries();
      pushToast('success', `Welcome back, ${res.user.displayName}`);
      navigate(res.user.onboardingCompleted ? '/' : '/onboarding');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to sign in');
    }
  }

  async function handleSignUp(values: SignUpInput) {
    setServerError(null);
    try {
      const res = await projectXService.signUp(values);
      setSession(res.token, res.user.id);
      await queryClient.invalidateQueries();
      pushToast('success', '18+ age assurance verified. Complete your profile.');
      navigate('/onboarding');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to create account');
    }
  }

  return (
    <div className="mx-auto flex min-h-[80dvh] max-w-md flex-col justify-center py-8">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-fill)] font-editorial text-2xl font-bold text-white">
          X
        </div>
        <h1 className="font-editorial text-2xl font-semibold">Project X</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          India-first, privacy-first community for authentic life & creativity.
        </p>
        <div className="mt-3 flex justify-center gap-2">
          <Badge tone="accent">18+ Verified Only</Badge>
          <Badge tone="success">DPDP Ready</Badge>
        </div>
      </div>

      <Card className="p-6">
        <div
          role="tablist"
          aria-label="Authentication options"
          className="mb-5 grid grid-cols-2 gap-1 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'sign-in'}
            onClick={() => {
              setServerError(null);
              setMode('sign-in');
            }}
            className={`min-h-[40px] rounded-[var(--radius-sm)] text-sm font-medium transition-colors ${
              mode === 'sign-in'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'sign-up'}
            onClick={() => {
              setServerError(null);
              setMode('sign-up');
            }}
            className={`min-h-[40px] rounded-[var(--radius-sm)] text-sm font-medium transition-colors ${
              mode === 'sign-up'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Create account
          </button>
        </div>

        {serverError ? (
          <div
            role="alert"
            className="mb-4 rounded-[var(--radius-md)] bg-[var(--status-error-bg)] p-3 text-sm text-[var(--status-error)]"
          >
            {serverError}
          </div>
        ) : null}

        {mode === 'sign-in' ? (
          <form onSubmit={signInForm.handleSubmit(handleSignIn)} className="space-y-4" noValidate>
            <div>
              <label htmlFor="signin-id" className="mb-1 block text-sm font-medium">
                Username, email, or phone
              </label>
              <input
                id="signin-id"
                type="text"
                autoComplete="username"
                {...signInForm.register('identifier')}
                className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
              {signInForm.formState.errors.identifier ? (
                <p className="mt-1 text-xs text-[var(--status-error)]">
                  {signInForm.formState.errors.identifier.message}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="signin-password" className="mb-1 block text-sm font-medium">
                Password
              </label>
              <input
                id="signin-password"
                type="password"
                autoComplete="current-password"
                {...signInForm.register('password')}
                className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
              {signInForm.formState.errors.password ? (
                <p className="mt-1 text-xs text-[var(--status-error)]">
                  {signInForm.formState.errors.password.message}
                </p>
              ) : null}
            </div>

            <Button type="submit" className="w-full" loading={signInForm.formState.isSubmitting}>
              <Lock className="h-4 w-4" />
              Sign in
            </Button>

            <div className="text-center">
              <button
                type="button"
                onClick={() => setMode('recovery')}
                className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
              >
                Forgot password or locked out?
              </button>
            </div>
          </form>
        ) : null}

        {mode === 'sign-up' ? (
          <form onSubmit={signUpForm.handleSubmit(handleSignUp)} className="space-y-4" noValidate>
            <div>
              <label htmlFor="signup-contact" className="mb-1 block text-sm font-medium">
                Email or Indian mobile (+91)
              </label>
              <input
                id="signup-contact"
                type="text"
                placeholder="you@example.in or +91 98XXXXXXXX"
                {...signUpForm.register('contact')}
                className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
              {signUpForm.formState.errors.contact ? (
                <p className="mt-1 text-xs text-[var(--status-error)]">
                  {signUpForm.formState.errors.contact.message}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="signup-password" className="mb-1 block text-sm font-medium">
                Password (min. 8 characters)
              </label>
              <input
                id="signup-password"
                type="password"
                autoComplete="new-password"
                {...signUpForm.register('password')}
                className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
              {signUpForm.formState.errors.password ? (
                <p className="mt-1 text-xs text-[var(--status-error)]">
                  {signUpForm.formState.errors.password.message}
                </p>
              ) : null}
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <ShieldCheck className="h-4 w-4 text-[var(--accent-secondary)]" />
                <span>Mandatory 18+ Age Assurance (Backend Verified)</span>
              </div>

              <div>
                <label htmlFor="signup-dob" className="mb-1 block text-xs font-medium">
                  Date of birth
                </label>
                <input
                  id="signup-dob"
                  type="date"
                  {...signUpForm.register('dateOfBirth')}
                  className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-sm"
                />
                {signUpForm.formState.errors.dateOfBirth ? (
                  <p className="mt-1 text-xs text-[var(--status-error)]">
                    {signUpForm.formState.errors.dateOfBirth.message}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="signup-method" className="mb-1 block text-xs font-medium">
                  Age-assurance verification channel
                </label>
                <select
                  id="signup-method"
                  {...signUpForm.register('ageAssuranceMethod')}
                  className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-sm"
                >
                  <option value="digilocker_token">DigiLocker Tokenized Age Proof</option>
                  <option value="verified_id_partner">Approved ID Assurance Partner</option>
                  <option value="document_check">Manual Redacted Age Check</option>
                </select>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Frontend DOB checks only guide input; the backend enforces 18+ verification before session activation.
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                {...signUpForm.register('dpdpConsent')}
                className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
              />
              <span>
                I confirm I am 18+ and acknowledge the DPDP Privacy Notice (data minimization, export & erasure rights, and zero auto-beautification policy).
              </span>
            </label>
            {signUpForm.formState.errors.dpdpConsent ? (
              <p className="text-xs text-[var(--status-error)]">
                {signUpForm.formState.errors.dpdpConsent.message}
              </p>
            ) : null}

            <Button type="submit" className="w-full" loading={signUpForm.formState.isSubmitting}>
              Verify 18+ & Continue
            </Button>
          </form>
        ) : null}

        {mode === 'recovery' ? (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold">Account Recovery</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Enter your verified email or phone number to receive a one-time recovery link.
            </p>
            <input
              type="text"
              value={recoveryContact}
              onChange={(e) => setRecoveryContact(e.target.value)}
              placeholder="you@example.in"
              aria-label="Recovery email or phone"
              className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
            {recoverySent ? (
              <div
                role="status"
                className="rounded-[var(--radius-md)] bg-[var(--status-success-bg)] p-3 text-xs text-[var(--status-success)]"
              >
                If an account matches {recoveryContact || 'your input'}, recovery instructions have been queued.
              </div>
            ) : null}
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  setRecoverySent(false);
                  setMode('sign-in');
                }}
              >
                Back
              </Button>
              <Button
                className="flex-1"
                disabled={!recoveryContact.trim()}
                onClick={() => setRecoverySent(true)}
              >
                Send recovery link
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
