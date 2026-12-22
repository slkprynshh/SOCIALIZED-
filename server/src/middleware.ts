import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { hasFirebaseAuth, hasSupabaseAuth, isProduction } from './config/env';
import { verifyAccessToken } from './services/auth';
import { verifyFirebaseIdToken } from './services/firebaseAuth';
import { verifySupabaseAccessToken } from './services/supabase';
import { logger } from './utils/logger';
import type { ServerStore } from './store';

export interface AuthenticatedRequest extends Request {
  viewerId: string | null;
  viewerRole: 'user' | 'moderator' | 'admin';
  requestId: string;
}

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const requestId = incoming && incoming.length <= 64 ? incoming : crypto.randomUUID();
  (req as AuthenticatedRequest).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  next();
}

export function timingAndLog(req: Request, res: Response, next: NextFunction): void {
  const start = performance.now();
  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    const elapsedMs = (performance.now() - start).toFixed(2);
    if (!res.headersSent) {
      res.setHeader('X-Response-Time-Ms', elapsedMs);
    }
    return originalJson(body);
  }) as Response['json'];

  res.on('finish', () => {
    if (req.path === '/api/v1/health' || req.path === '/api/v1/ready') return;
    logger.info('http_request', {
      requestId: (req as AuthenticatedRequest).requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Number((performance.now() - start).toFixed(2)),
    });
  });
  next();
}

export function attachViewer(store: ServerStore) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.header('authorization');
    let viewerId: string | null = null;
    let viewerRole: 'user' | 'moderator' | 'admin' = 'user';

    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();

      // 1a. Real Firebase Auth ID token verification (RS256) when configured
      if (hasFirebaseAuth) {
        const fb = await verifyFirebaseIdToken(token);
        if (fb) {
          viewerId = fb.userId;
          viewerRole = fb.role;
        }
      }

      // 1b. Real Supabase Auth verification when configured
      if (!viewerId && hasSupabaseAuth) {
        const supa = await verifySupabaseAccessToken(token);
        if (supa) {
          viewerId = supa.userId;
          viewerRole = supa.role;
        }
      }

      // 2. Signed HS256 JWT verification
      if (!viewerId) {
        const verified = verifyAccessToken(token);
        if (verified) {
          viewerId = verified.sub;
          viewerRole = verified.role;
        }
      }

      // 3. Explicit dev/test fallback ONLY — strictly disabled when NODE_ENV=production
      if (!viewerId && !isProduction && store.tokens[token]) {
        viewerId = store.tokens[token]!;
        viewerRole = store.rolesByUser[viewerId] ?? 'user';
      }
    }

    (req as AuthenticatedRequest).viewerId = viewerId;
    (req as AuthenticatedRequest).viewerRole = viewerRole;
    next();
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const viewerId = (req as AuthenticatedRequest).viewerId;
  if (!viewerId) {
    res.status(401).json({
      code: 'SESSION_EXPIRED',
      message: 'Authentication required.',
      requestId: (req as AuthenticatedRequest).requestId,
    });
    return;
  }
  next();
}

export function requireRole(allowed: Array<'moderator' | 'admin'>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authReq = req as AuthenticatedRequest;
    if (!authReq.viewerId) {
      res.status(401).json({
        code: 'SESSION_EXPIRED',
        message: 'Authentication required.',
        requestId: authReq.requestId,
      });
      return;
    }
    if (authReq.viewerRole === 'user' || !allowed.includes(authReq.viewerRole)) {
      res.status(403).json({
        code: 'FORBIDDEN',
        message: 'Insufficient administrative permissions.',
        requestId: authReq.requestId,
      });
      return;
    }
    next();
  };
}

export interface RateLimitStore {
  increment(key: string, windowMs: number): { count: number; resetAt: number };
}

class InMemoryRateLimitStore implements RateLimitStore {
  private hits = new Map<string, { count: number; resetAt: number }>();

  increment(key: string, windowMs: number): { count: number; resetAt: number } {
    const now = Date.now();
    const record = this.hits.get(key);
    if (!record || record.resetAt <= now) {
      const fresh = { count: 1, resetAt: now + windowMs };
      this.hits.set(key, fresh);
      return fresh;
    }
    record.count += 1;
    return record;
  }
}

export function createSimpleRateLimiter(
  maxRequests: number,
  windowMs: number,
  category = 'general',
  store: RateLimitStore = new InMemoryRateLimitStore(),
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authReq = req as AuthenticatedRequest;
    const identity = authReq.viewerId ?? req.ip ?? 'local';
    const record = store.increment(`${category}:${identity}`, windowMs);
    if (record.count > maxRequests) {
      res.status(429).json({
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please slow down and try again.',
        requestId: authReq.requestId,
      });
      return;
    }
    next();
  };
}

export function safeErrorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const authReq = req as AuthenticatedRequest;
  if (err.message === 'CORS origin blocked by policy') {
    res.status(403).json({
      code: 'CORS_ORIGIN_DENIED',
      message: 'Origin is not permitted by CORS policy.',
      requestId: authReq.requestId,
    });
    return;
  }
  logger.error('unhandled_error', {
    requestId: authReq.requestId,
    path: req.path,
    error: err.message,
  });
  res.status(500).json({
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred.',
    requestId: authReq.requestId,
  });
}
