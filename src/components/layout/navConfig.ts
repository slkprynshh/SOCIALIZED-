import type React from 'react';
import { Compass, Home, Users, User, Layers } from 'lucide-react';

export interface PrimaryNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

export const PRIMARY_NAV: PrimaryNavItem[] = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/discover', label: 'Discover', icon: Compass },
  { to: '/spaces', label: 'Spaces', icon: Layers },
  { to: '/connect', label: 'Connect', icon: Users },
  { to: '/me', label: 'Me', icon: User },
];
