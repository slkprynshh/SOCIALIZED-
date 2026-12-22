import jwt from 'jsonwebtoken';
import { hasFirebaseAuth, serverEnv } from '../config/env';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> | null = null;
let cachedCertsExpiresAt = 0;

export interface VerifiedFirebaseIdentity {
  userId: string;
  email: string | null;
  emailVerified: boolean;
  role: 'user' | 'moderator' | 'admin';
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCertsExpiresAt > now) {
    return cachedCerts;
  }
  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Firebase public signing certificates (${response.status})`);
  }
  const cacheControl = response.headers.get('cache-control') ?? '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Number.parseInt(maxAgeMatch[1]!, 10) : 3600;
  cachedCerts = (await response.json()) as Record<string, string>;
  cachedCertsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256) against Google's
 * SecureToken X.509 certificates, enforcing issuer, audience, expiry, and subject.
 *
 * Note: For immediate session revocation checks (checkRevoked: true), upgrade this
 * helper to firebase-admin's admin.auth().verifyIdToken(token, true).
 */
export async function verifyFirebaseIdToken(
  token: string,
  expectedProjectId = serverEnv.FIREBASE_PROJECT_ID,
): Promise<VerifiedFirebaseIdentity | null> {
  if (!hasFirebaseAuth && !expectedProjectId) return null;
  try {
    const unverifiedHeader = jwt.decode(token, { complete: true })?.header;
    if (!unverifiedHeader || unverifiedHeader.alg !== 'RS256' || !unverifiedHeader.kid) {
      return null;
    }

    const certs = await fetchGooglePublicCerts();
    const publicKey = certs[unverifiedHeader.kid];
    if (!publicKey) return null;

    const decoded = jwt.verify(token, publicKey, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${expectedProjectId}`,
      audience: expectedProjectId,
    }) as jwt.JwtPayload;

    if (typeof decoded.sub !== 'string' || decoded.sub.length === 0) return null;
    const rawRole = decoded.role;
    const role = rawRole === 'admin' || rawRole === 'moderator' ? rawRole : 'user';

    return {
      userId: decoded.sub,
      email: typeof decoded.email === 'string' ? decoded.email : null,
      emailVerified: Boolean(decoded.email_verified),
      role,
    };
  } catch {
    return null;
  }
}
