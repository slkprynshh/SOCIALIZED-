import type { InterestCategory } from '@/contracts';

export function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return '';
  const seconds = Math.max(0, Math.floor(diffMs / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatCompactCount(count: number): string {
  if (count < 1000) return String(count);
  if (count < 100000) {
    return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}K`;
  }
  if (count < 10000000) {
    return `${(count / 100000).toFixed(1)}L`;
  }
  return `${(count / 10000000).toFixed(1)}Cr`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

const LOCAL_WEBP_VARIANTS: Record<string, { fullWidth: number; widths: number[] }> = {
  '/images/ahmedabad-pol-dusk.webp': { fullWidth: 1152, widths: [480, 800] },
  '/images/chand-baori-dawn.webp': { fullWidth: 1024, widths: [480, 800] },
  '/images/grwm-handloom.webp': { fullWidth: 675, widths: [480] },
  '/images/jaipur-pottery.webp': { fullWidth: 675, widths: [480] },
  '/images/malleswaram-morning.webp': { fullWidth: 864, widths: [480, 800] },
  '/images/marine-drive-monsoon.webp': { fullWidth: 675, widths: [480] },
  '/images/people-ahmedabad-portrait.webp': { fullWidth: 864, widths: [480, 800] },
  '/images/people-bengaluru-coffee.webp': { fullWidth: 864, widths: [480, 800] },
  '/images/stepwell-gallery.webp': { fullWidth: 1024, widths: [480, 800] },
};

export function optimizeMediaUrl(url: string, width = 800): string {
  if (!url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) {
    return url;
  }
  const [prefix, rest] = url.split('/image/upload/');
  if (!rest || rest.startsWith('f_auto') || rest.startsWith('q_auto')) {
    return url;
  }
  return `${prefix}/image/upload/f_auto,q_auto,w_${width},c_limit/${rest}`;
}

export function buildLocalSrcSet(url: string): string | undefined {
  const meta = LOCAL_WEBP_VARIANTS[url];
  if (meta) {
    const base = url.slice(0, -5);
    const parts = meta.widths.map((w) => `${base}-${w}w.webp ${w}w`);
    parts.push(`${url} ${meta.fullWidth}w`);
    return parts.join(', ');
  }
  if (url.includes('res.cloudinary.com') && url.includes('/image/upload/')) {
    return [480, 800, 1200]
      .map((w) => `${optimizeMediaUrl(url, w)} ${w}w`)
      .join(', ');
  }
  return undefined;
}

export function calculateAgeYears(dobIso: string): number {
  const dob = new Date(dobIso);
  if (Number.isNaN(dob.getTime())) return 0;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age;
}

export function sanitizeText(input: string): string {
  return input.replace(/[<>]/g, '').trim();
}

export const INTEREST_LABELS: Record<InterestCategory, string> = {
  'everyday-life': 'Everyday Life',
  'places-travel': 'Places & Travel',
  photography: 'Photography',
  'fashion-style': 'Fashion & Style',
  'grooming-care': 'Grooming & Care',
  grwm: 'GRWM',
  'food-culture': 'Food & Culture',
  'creative-arts': 'Creative Arts',
};

export function detectConstrainedConnection(): boolean {
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const conn = nav.connection;
  if (!conn) return false;
  return Boolean(conn.saveData || conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g');
}
