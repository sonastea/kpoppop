// Before React
import './utils/test-effects';
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import * as fc from 'fast-check';
import { afterEach, vi } from 'vitest';

// How long `findBy` and `waitFor` can take before they fail. Busy machines, like the ones of CI, need
// more than the default second for what is only downloaded once it's needed.
configure({ asyncUtilTimeout: 5000 });

// Property tests render components on each run, so do fewer than the default 100 and unmount after
// each one. New inputs are tried every time.
declare global {
  // The types of Node aren't here, because the site doesn't have the rest of it
  function setImmediate(callback: (value: unknown) => void): void;
}

fc.configureGlobal({ numRuns: 25 });
fc.installGlobalPlugin(fc.afterEach(cleanup));

// Looking for a smaller input that fails too stops here, between two of them. The `testTimeout` would
// come first otherwise, and not say what any of them were.
const SHRINK_UNTIL = 15000;
const realNow = performance.now.bind(performance);
type Run = fc.Property<unknown>['run'];
fc.installGlobalPlugin(() => {
  const start = realNow();
  let hasFailed = false;
  return {
    decorateRun:
      (run: Run): Run =>
      async (value, context) => {
        if (hasFailed && realNow() - start > SHRINK_UNTIL) return new fc.PreconditionFailure(true);
        const result = await run(value, context);
        hasFailed ||= !!result && 'error' in result;
        return result;
      },
  };
});

// jsdom draws its next frame with a `setTimeout`. When that's a fake one it's gone with the fake clock,
// but jsdom keeps waiting for it: there would be no frames until the end of the file, and dialogs
// would never close. So it always uses the real one. `requestAnimationFrame` itself can still be fake.
const real = { setTimeout, clearTimeout };
const scheduler = Object.getPrototypeOf((globalThis as any).jsdom.window._renderingScheduler);
for (const method of ['requestFrame', 'requestStyleUpdate', 'cancelFrame']) {
  const original = scheduler[method];
  scheduler[method] = function (...args: unknown[]) {
    const current = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
    Object.assign(globalThis, real);
    try {
      return original.apply(this, args);
    } finally {
      Object.assign(globalThis, current);
    }
  };
}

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

// Reduced motion also turns off auto-animate, which needs the Web Animations API. The mouse makes
// it a computer instead of a phone.
window.matchMedia = (query: string) =>
  ({
    matches: /prefers-reduced-motion|pointer: fine/.test(query),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }) as unknown as MediaQueryList;
