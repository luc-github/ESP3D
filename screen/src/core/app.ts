/*
 * Tiny screen framework: hash router, screens that render to an HTML string,
 * event delegation through data attributes, plus app-wide toast and confirm
 * dialog.
 *
 * In screen templates:
 *   data-action="name"  on a clickable element calls screen.actions.name(el, event)
 *   data-arg="value"    is available to the action as el.dataset.arg
 *   data-input="name"   on an <input> calls the action on every input event
 *   data-enter="name"   on an <input> calls the action when Enter is pressed
 *   href="#/route?x=1"  navigates (see `link()`)
 */
import { esc } from "./html";
import { icon } from "./icons";
import { morph } from "./morph";
import { printer } from "./printer";

export type Action = (el: HTMLElement, ev: Event) => void;

export abstract class Screen<S extends object = Record<string, never>> {
    /** Local UI state. Change it with setState() so the screen re-renders. */
    protected state: S;
    /** Handlers referenced from data-action / data-input / data-enter. */
    actions: Record<string, Action> = {};

    constructor(
        protected readonly app: App,
        protected readonly params: URLSearchParams
    ) {
        this.state = this.initialState();
    }

    protected initialState(): S {
        return {} as S;
    }

    protected setState(patch: Partial<S>) {
        Object.assign(this.state, patch);
        this.app.requestRender();
    }

    /** Route of the parent screen: ?back=... overrides the default. */
    protected back(fallback: string): string {
        return this.params.get("back") || fallback;
    }

    /** Called after the screen is shown for the first time. */
    mount(): void {}
    /** Called before the screen is replaced. */
    unmount(): void {}
    /** Called after every render. */
    afterRender(): void {}

    abstract render(): string;
}

export type ScreenCtor = new (app: App, params: URLSearchParams) => Screen<object>;

interface ConfirmOptions {
    title: string;
    body?: string;
    confirmLabel: string;
    danger?: boolean;
}

interface Dialog extends ConfirmOptions {
    resolve: (ok: boolean) => void;
}

/** "#/keypad?h=e0" for route "keypad" and params {h: "e0"}. */
export function link(route: string, params: Record<string, string> = {}): string {
    const q = new URLSearchParams(params).toString();
    return `#/${route}${q ? "?" + q : ""}`;
}

export class App {
    private screen: Screen<object> | null = null;
    private route = "";
    private renderQueued = false;
    private toastText = "";
    private toastTimer = 0;
    private dialog: Dialog | null = null;

    constructor(
        readonly root: HTMLElement,
        private readonly routes: Record<string, ScreenCtor>,
        private readonly home: string
    ) {
        window.addEventListener("hashchange", () => this.onRoute());
        root.addEventListener("click", (ev) => this.onClick(ev));
        root.addEventListener("input", (ev) => this.onInput(ev, "input"));
        root.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter") this.onInput(ev, "enter");
        });
        printer.subscribe(() => this.requestRender());
    }

    start() {
        this.onRoute();
    }

    get currentRoute(): string {
        return this.route;
    }

    go(route: string, params: Record<string, string> = {}) {
        const target = link(route, params);
        if (location.hash === target) this.onRoute();
        else location.hash = target;
    }

    toast(text: string) {
        this.toastText = text;
        window.clearTimeout(this.toastTimer);
        this.toastTimer = window.setTimeout(() => {
            this.toastText = "";
            this.requestRender();
        }, 2400);
        this.requestRender();
    }

    confirm(options: ConfirmOptions): Promise<boolean> {
        return new Promise((resolve) => {
            this.dialog = { ...options, resolve };
            this.requestRender();
        });
    }

    requestRender() {
        if (this.renderQueued) return;
        this.renderQueued = true;
        queueMicrotask(() => {
            this.renderQueued = false;
            this.render();
        });
    }

    private onRoute() {
        const hash = location.hash.replace(/^#\/?/, "");
        const [name, query = ""] = hash.split("?");
        const route = this.routes[name] ? name : this.home;
        this.screen?.unmount();
        this.dialog?.resolve(false);
        this.dialog = null;
        this.route = route;
        this.screen = new this.routes[route](this, new URLSearchParams(query));
        this.render();
        this.screen.mount();
    }

    private render() {
        if (!this.screen) return;
        // Wrap the screen so a route change never morphs one screen into another.
        const html =
            `<div class="screen-host" data-key="${esc(this.route)}">${this.screen.render()}</div>` +
            this.renderOverlays();
        morph(this.root, html);
        this.screen.afterRender();
    }

    private renderOverlays(): string {
        let html = "";
        if (this.toastText) {
            html += `<div class="toast" role="status">${esc(this.toastText)}</div>`;
        }
        const d = this.dialog;
        if (d) {
            html += `
<div class="backdrop" data-action="app:cancel">
  <div class="sheet" role="alertdialog" aria-modal="true" aria-label="${esc(d.title)}">
    <span class="sheet-title">${esc(d.title)}</span>
    ${d.body ? `<span class="sheet-body">${esc(d.body)}</span>` : ""}
    <div class="row-2">
      <button class="btn btn-secondary" data-action="app:cancel">Cancel</button>
      <button class="btn ${d.danger ? "btn-red" : "btn-green"}" data-action="app:ok">
        ${d.danger ? icon("trash", 18) : icon("check", 18)}${esc(d.confirmLabel)}</button>
    </div>
  </div>
</div>`;
        }
        return html;
    }

    private onClick(ev: Event) {
        const target = ev.target as HTMLElement;
        const el = target.closest<HTMLElement>("[data-action]");
        if (!el || !this.root.contains(el)) return;
        const name = el.dataset.action!;
        if (name.startsWith("app:")) {
            // A click inside the sheet bubbles to the backdrop: ignore it.
            if (name === "app:cancel" && el.classList.contains("backdrop") && target !== el) return;
            const d = this.dialog;
            this.dialog = null;
            d?.resolve(name === "app:ok");
            this.requestRender();
            return;
        }
        if (el.hasAttribute("disabled")) return;
        ev.preventDefault();
        this.screen?.actions[name]?.(el, ev);
    }

    private onInput(ev: Event, kind: "input" | "enter") {
        const el = ev.target as HTMLElement;
        const name = kind === "input" ? el.dataset.input : el.dataset.enter;
        if (!name) return;
        if (kind === "enter") ev.preventDefault();
        this.screen?.actions[name]?.(el, ev);
    }
}
