import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

// jsdom does not scroll; screens call window.scrollTo when they change.
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};
// jsdom has no layout: report the size once, like a browser does when it starts observing.
globalThis.ResizeObserver = class {
  constructor(callback) { this.callback = callback; }
  observe() { this.callback(); }
  disconnect() {}
};
