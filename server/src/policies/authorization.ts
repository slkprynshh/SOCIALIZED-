import type { NextFunction, Request, Response } from 'express';
import type { PostItem, UserProfile } from '../../src/contracts/index';
import type { AuthenticatedRequest } from '../middleware';
import { serverCanViewPost, type ServerStore } from '../store';

export function requireAuthenticatedUser(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.viewerId) {
    res.status(401).json({
      code: 'SESSION_EXPIRED',
      message: 'Authentication required.',
      requestId: authReq.requestId,
    });
    return;
  }
  next();
}

export function requireActiveAccount(store: ServerStore) {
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
    const status = store.accountStatusByUser[authReq.viewerId] ?? 'active';
    if (status !== 'active') {
      res.status(403).json({
        code: 'ACCOUNT_RESTRICTED',
        message: 'This account is suspended or deactivated.',
        requestId: authReq.requestId,
      });
      return;
    }
    next();
  };
}

export function requireVerifiedAdult(store: ServerStore) {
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
    const user = store.users.find((u) => u.id === authReq.viewerId);
    if (!user || user.ageVerificationStatus !== 'verified_18_plus') {
      res.status(403).json({
        code: 'AGE_VERIFICATION_REQUIRED',
        message: 'Verified 18+ age assurance is required for this action.',
        requestId: authReq.requestId,
      });
      return;
    }
    next();
  };
}

export function requireResourceOwner(ownerId: string, viewerId: string): boolean {
  return ownerId === viewerId;
}

export function requireModerator(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.viewerId) {
    res.status(401).json({
      code: 'SESSION_EXPIRED',
      message: 'Authentication required.',
      requestId: authReq.requestId,
    });
    return;
  }
  if (authReq.viewerRole !== 'moderator' && authReq.viewerRole !== 'admin') {
    res.status(403).json({
      code: 'FORBIDDEN',
      message: 'Moderator permission required.',
      requestId: authReq.requestId,
    });
    return;
  }
  next();
}

export function requireAdministrator(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.viewerId) {
    res.status(401).json({
      code: 'SESSION_EXPIRED',
      message: 'Authentication required.',
      requestId: authReq.requestId,
    });
    return;
  }
  if (authReq.viewerRole !== 'admin') {
    res.status(403).json({
      code: 'FORBIDDEN',
      message: 'Administrator permission required.',
      requestId: authReq.requestId,
    });
    return;
  }
  next();
}

export function canViewPost(store: ServerStore, viewerId: string | null, post: PostItem): boolean {
  return serverCanViewPost(store, viewerId, post);
}

export function canViewProfile(
  store: ServerStore,
  viewerId: string | null,
  profile: UserProfile,
): boolean {
  const status = store.accountStatusByUser[profile.id] ?? 'active';
  if (status !== 'active' && viewerId !== profile.id) return false;
  if (!viewerId) return true;
  if (viewerId === profile.id) return true;
  const blockedByViewer = store.blockedByUser[viewerId] ?? [];
  const blockedByTarget = store.blockedByUser[profile.id] ?? [];
  return !blockedByViewer.includes(profile.id) && !blockedByTarget.includes(viewerId);
}

export function canInteractWithPost(
  store: ServerStore,
  viewerId: string,
  post: PostItem,
): boolean {
  const status = store.accountStatusByUser[viewerId] ?? 'active';
  if (status !== 'active') return false;
  return serverCanViewPost(store, viewerId, post);
}
