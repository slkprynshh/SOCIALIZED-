import '@testing-library/jest-dom/vitest';
import { beforeEach, vi } from 'vitest';
import { mockBackend } from '@/services/mock/mockBackend';

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

Object.defineProperty(window, 'IntersectionObserver', {
  writable: true,
  value: MockIntersectionObserver,
});

window.scrollTo = vi.fn();

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  mockBackend.resetDemoState();
});
