import '@testing-library/jest-dom';
import { TextEncoder } from 'node:util';

// jsdom does not provide TextEncoder (browsers do). The quiz validator uses it to measure file size in bytes.
if (typeof globalThis.TextEncoder === 'undefined') Object.assign(globalThis, { TextEncoder });
