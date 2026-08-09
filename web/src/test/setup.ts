import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// jsdom keeps the document between tests otherwise, so one test's markup leaks into
// the next one's queries.
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// The cart persists to localStorage, and jsdom shares one instance across the file.
// Clearing it keeps each test's cart independent.
beforeEach(() => {
  window.localStorage.clear();
});
