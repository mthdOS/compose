import { cleanup } from "@testing-library/react";
import { trackPointerFocus } from "@compose/ui/lib/focus";
import { afterEach, beforeAll } from "vitest";
import "./styles.css";

beforeAll(() => trackPointerFocus());

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove("dark");
});
