import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(cleanup);
Object.defineProperty(window, "matchMedia", { writable: true, value: (query: string) => ({
  matches: query.includes("prefers-reduced-motion"), media: query,
  addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
}) });
Element.prototype.scrollIntoView = () => {};
