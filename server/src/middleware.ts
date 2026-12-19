import type { NextFunction, Request, Response } from 'express';
import type { ServerStore } from './store';

export interface AuthenticatedRequest extends Request {
  viewerId: string | null;
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  next();
}

export function timingHeader(_req: Request, res: Response, next: NextFunction): void {
  const start = performance.now();
  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    const elapsedMs = (performance.now() - start).toFixed(2);
    if (!res.headersSent) {
      res.setHeader('X-Response-Time-Ms', elapsedMs);
    }
    return originalJson(body);
  }) as Response['json'];
  next();
}

export function attachViewer(store: ServerStore) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.header('authorization');
    let viewerId: string | null = null;
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      viewerId = store.tokens[token] ?? null;
    }
    (req as AuthenticatedRequest).viewerId = viewerId;
    next();
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const viewerId = (req as AuthenticatedRequest).viewerId;
  if (!viewerId) {
    res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Authentication required.' });
    return;
  }
  next();
}

export function createSimpleRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || 'local';
    const now = Date.now();
    const record = hits.get(key);
    if (!record || record.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    record.count += 1;
    if (record.count > maxRequests) {
      res.status(429).json({ code: 'RATE_LIMITED', message: 'Too many requests.' });
      return;
    }
    next();
  };
}
