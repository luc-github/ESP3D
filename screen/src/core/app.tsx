/*
 * App shell: hash router, app-wide toast and confirm sheet.
 *
 * Screens are components that receive the route's query string as `params`.
 * The whole tree re-renders whenever the printer model changes (it ticks once
 * a second); Preact's diff keeps that cheap and preserves focus and taps.
 */
import { ComponentType } from "preact";
import { useEffect, useReducer, useState } from "preact/hooks";
import { Icon } from "./icons";
import { printer } from "./printer";

export interface ScreenProps {
    params: URLSearchParams;
}

export type ScreenComponent = ComponentType<ScreenProps>;

/** "#/keypad?h=e0" for route "keypad" and params {h: "e0"}. */
export function link(route: string, params: Record<string, string> = {}): string {
    const q = new URLSearchParams(params).toString();
    return `#/${route}${q ? "?" + q : ""}`;
}

export function go(route: string, params: Record<string, string> = {}) {
    location.hash = link(route, params);
}

/** Parent route: ?back=... overrides the screen's default. */
export function backOf(params: URLSearchParams, fallback: string): string {
    return params.get("back") || fallback;
}

export function currentRoute(): { name: string; query: string } {
    const [name, query = ""] = location.hash.replace(/^#\/?/, "").split("?");
    return { name, query };
}

// ------------------------------------------------------------ overlays

interface ConfirmOptions {
    title: string;
    body?: string;
    confirmLabel: string;
    danger?: boolean;
}

let toastText = "";
let toastTimer = 0;
let dialog: (ConfirmOptions & { resolve: (ok: boolean) => void }) | null = null;
const overlayListeners = new Set<() => void>();
const notify = () => overlayListeners.forEach((fn) => fn());

export function toast(text: string) {
    toastText = text;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
        toastText = "";
        notify();
    }, 2400);
    notify();
}

export function confirm(options: ConfirmOptions): Promise<boolean> {
    dialog?.resolve(false);
    return new Promise((resolve) => {
        dialog = { ...options, resolve };
        notify();
    });
}

function closeDialog(ok: boolean) {
    const d = dialog;
    dialog = null;
    d?.resolve(ok);
    notify();
}

function Sheet({ d }: { d: ConfirmOptions }) {
    return (
        <div class="backdrop" onClick={(e) => e.target === e.currentTarget && closeDialog(false)}>
            <div class="sheet" role="alertdialog" aria-modal="true" aria-label={d.title}>
                <span class="sheet-title">{d.title}</span>
                {d.body && <span class="sheet-body">{d.body}</span>}
                <div class="row-2">
                    <button class="btn btn-secondary" onClick={() => closeDialog(false)}>
                        Cancel
                    </button>
                    <button class={`btn ${d.danger ? "btn-red" : "btn-green"}`} onClick={() => closeDialog(true)}>
                        <Icon name={d.danger ? "trash" : "check"} size={18} />
                        {d.confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}

// --------------------------------------------------------------- shell

export function App({ routes, home }: { routes: Record<string, ScreenComponent>; home: string }) {
    const [route, setRoute] = useState(currentRoute);
    const [, bump] = useReducer((n: number) => n + 1, 0);
    const rerender = () => bump(0);

    useEffect(() => {
        const onHash = () => {
            if (dialog) closeDialog(false);
            setRoute(currentRoute());
        };
        addEventListener("hashchange", onHash);
        overlayListeners.add(rerender);
        const unsubscribe = printer.subscribe(rerender);
        return () => {
            removeEventListener("hashchange", onHash);
            overlayListeners.delete(rerender);
            unsubscribe();
        };
    }, []);

    const name = routes[route.name] ? route.name : home;
    const Screen = routes[name];
    return (
        <>
            {/* key: a new route (or query) mounts a fresh screen with fresh state */}
            <Screen key={name + "?" + route.query} params={new URLSearchParams(route.query)} />
            {toastText && (
                <div class="toast" role="status">
                    {toastText}
                </div>
            )}
            {dialog && <Sheet d={dialog} />}
        </>
    );
}
