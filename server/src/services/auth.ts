import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { serverEnv } from '../config/env';

const BCRYPT_ROUNDS = 10;
const revokedTokenJtis = new Set<string>();

export interface VerifiedTokenPayload {
  sub: string;
  role: 'user' | 'moderator' | 'admin';
  jti?: string;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function issueAccessToken(userId: string, role: 'user' | 'moderator' | 'admin' = 'user'): string {
  const jti = crypto.randomUUID();
  return jwt.sign({ sub: userId, role, jti }, serverEnv.JWT_SECRET, {
    algorithm: 'HS256',
    issuer: serverEnv.JWT_ISSUER,
    audience: serverEnv.JWT_AUDIENCE,
    expiresIn: '24h',
  });
}

export function verifyAccessToken(token: string): VerifiedTokenPayload | null {
  try {
    const decoded = jwt.verify(token, serverEnv.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: serverEnv.JWT_ISSUER,
      audience: serverEnv.JWT_AUDIENCE,
    }) as jwt.JwtPayload;

    if (typeof decoded.sub !== 'string') return null;
    if (typeof decoded.jti === 'string' && revokedTokenJtis.has(decoded.jti)) {
      return null;
    }
    const role =
      decoded.role === 'admin' || decoded.role === 'moderator' ? decoded.role : 'user';
    return { sub: decoded.sub, role, jti: typeof decoded.jti === 'string' ? decoded.jti : undefined };
  } catch {
    return null;
  }
}

export function revokeAccessToken(token: string): void {
  const payload = verifyAccessToken(token);
  if (payload?.jti) {
    revokedTokenJtis.add(payload.jti);
  }
}
