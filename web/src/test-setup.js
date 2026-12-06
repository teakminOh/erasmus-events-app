import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

// jsdom does not scroll; screens call window.scrollTo when they change.
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};
