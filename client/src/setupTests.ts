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

// jsdom doesn't download images, so say so instead of never responding
vi.stubGlobal(
  'Image',
  class {
    onerror?: () => void;
    set src(_: string) {
      queueMicrotask(() => this.onerror?.());
    }
  }
);

vi.stubGlobal('IntersectionObserver', ObserverStub);
vi.stubGlobal('ResizeObserver', ObserverStub);

// There are none to wait for
Element.prototype.getAnimations = () => [];
Element.prototype.animate = () => ({ cancel() {}, addEventListener() {} }) as unknown as Animation;

// Reduced motion also turns off auto-animate, which needs the Web Animations API
window.matchMedia = (query: string) =>
  ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }) as unknown as MediaQueryList;
