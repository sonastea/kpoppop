import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import * as fc from 'fast-check';
import { afterEach, vi } from 'vitest';

// Property tests render components on each run, so do fewer than the default 100 and unmount after
// each one. New inputs are tried every time.
fc.configureGlobal({ numRuns: 25 });
fc.installGlobalPlugin(fc.afterEach(cleanup));

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

// Browser APIs that jsdom doesn't implement
class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

vi.stubGlobal('IntersectionObserver', ObserverStub);
vi.stubGlobal('ResizeObserver', ObserverStub);

// Reduced motion also turns off auto-animate, which needs the Web Animations API
window.matchMedia = (query: string) =>
  ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }) as unknown as MediaQueryList;
