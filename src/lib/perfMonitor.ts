export interface StyliqPerfStats {
  longTaskCount: number;
  maxLongTaskMs: number;
  totalBlockingMs: number;
  lastLongTaskAt: number | null;
}

declare global {
  interface Window {
    __STYLIQ_PERF__?: StyliqPerfStats & { reset: () => void };
  }
}

export function installDevPerfMonitor(): (() => void) | undefined {
  if (!import.meta.env.DEV || typeof window === 'undefined') return undefined;
  if (typeof PerformanceObserver === 'undefined') return undefined;

  const stats: StyliqPerfStats & { reset: () => void } = {
    longTaskCount: 0,
    maxLongTaskMs: 0,
    totalBlockingMs: 0,
    lastLongTaskAt: null,
    reset() {
      this.longTaskCount = 0;
      this.maxLongTaskMs = 0;
      this.totalBlockingMs = 0;
      this.lastLongTaskAt = null;
    },
  };
  window.__STYLIQ_PERF__ = stats;

  let observer: PerformanceObserver | null = null;
  try {
    observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.duration > 50) {
          stats.longTaskCount += 1;
          stats.maxLongTaskMs = Math.max(stats.maxLongTaskMs, entry.duration);
          stats.totalBlockingMs += entry.duration - 50;
          stats.lastLongTaskAt = Date.now();
          console.debug(
            `[styliq-perf] longtask ${entry.duration.toFixed(1)}ms (${entry.name || 'self'})`,
          );
        }
      }
    });
    observer.observe({ type: 'longtask', buffered: true });
  } catch {
    // Browser does not support longtask entry type
    observer = null;
  }

  return () => {
    observer?.disconnect();
  };
}
