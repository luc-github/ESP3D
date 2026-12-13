import { act, cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { vi } from "vitest";
import { App, toast } from "../src/core/app";
import { Printer, printer } from "../src/core/printer";
import { HOME, routes, watchJobEnd } from "../src/routes";

let unwatch: (() => void) | null = null;

/** Fresh printer state, no route, no overlay, nothing mounted. */
export function resetApp() {
    cleanup();
    unwatch?.();
    unwatch = null;
    // Close a leftover confirm sheet / toast from a previous test.
    act(() => {
        location.hash = "";
        window.dispatchEvent(new HashChangeEvent("hashchange"));
        toast("");
    });
    vi.restoreAllMocks(); // spies are own properties of the singleton
    vi.clearAllTimers();
    const fresh = new Printer();
    vi.clearAllTimers(); // drop the interval the throwaway instance started
    Object.assign(printer, fresh);
    // The singleton's own clock, as started by its constructor.
    setInterval(() => (printer as unknown as { tick(): void }).tick(), 1000);
}

/** Render the whole app (router, overlays) at a route, like the real page. */
export function renderApp(route = HOME) {
    location.hash = `#/${route}`;
    unwatch = watchJobEnd(printer);
    return render(<App routes={routes} home={HOME} />);
}

/** Navigate like a link click. */
export function nav(route: string) {
    act(() => {
        location.hash = `#/${route}`;
        window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
}

/** Let the app react to a hash change made by app code (go()). */
export function settle() {
    act(() => {
        window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
}

/** Advance the printer clock by n seconds and re-render. */
export function tick(seconds = 1) {
    act(() => {
        vi.advanceTimersByTime(seconds * 1000);
    });
}

/** Change the model outside of a UI event and re-render. */
export function update(fn: () => void) {
    act(fn);
}

export function click(el: Element) {
    fireEvent.click(el);
}

export const byLabel = (label: string | RegExp) => screen.getByLabelText(label);
export const button = (name: string | RegExp) => screen.getByRole("button", { name });
export const h1 = () => screen.getByRole("heading", { level: 1 }).textContent;
export const route = () => location.hash.replace(/^#\/?/, "").split("?")[0];

/** G-code sent to the printer since the spy was created. */
export function spySend() {
    const spy = vi.spyOn(printer, "send");
    spy.mockClear();
    return () => spy.mock.calls.map((c) => c[0]);
}

export { printer, screen };
