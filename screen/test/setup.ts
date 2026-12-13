/*
 * Runs before every test file.
 *
 * The printer model is a module singleton that ticks every second. Timers are
 * faked before it is imported (vi.hoisted runs ahead of the imports), so tests
 * move time explicitly with vi.advanceTimersByTime(), and every test starts
 * from a fresh printer.
 */
import { cleanup } from "@testing-library/preact";
import { afterEach, beforeEach, vi } from "vitest";
import { resetApp } from "./helpers";

vi.hoisted(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
});

beforeEach(() => resetApp());
afterEach(() => cleanup());
