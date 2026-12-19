import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { hasSupabaseAuth, serverEnv } from '../config/env';

let anonClient: SupabaseClient | null = null;
let serviceClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!hasSupabaseAuth) return null;
  if (!anonClient) {
    anonClient = createClient(serverEnv.SUPABASE_URL, serverEnv.SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return anonClient;
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!serverEnv.SUPABASE_URL || !serverEnv.SUPABASE_SERVICE_ROLE_KEY) return null;
  if (!serviceClient) {
    serviceClient = createClient(serverEnv.SUPABASE_URL, serverEnv.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return serviceClient;
}

export interface VerifiedSupabaseIdentity {
  userId: string;
  email: string | null;
  role: 'user' | 'moderator' | 'admin';
}

/**
 * Verifies a Supabase Auth access token server-side via Auth API (getUser).
 * Never trusts client-supplied user IDs.
 */
export async function verifySupabaseAccessToken(
  token: string,
): Promise<VerifiedSupabaseIdentity | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return null;
    const rawRole = data.user.app_metadata?.role;
    const role = rawRole === 'admin' || rawRole === 'moderator' ? rawRole : 'user';
    return {
      userId: data.user.id,
      email: data.user.email ?? null,
      role,
    };
  } catch {
    return null;
  }
}
