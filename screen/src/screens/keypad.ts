import { Screen } from "../core/app";
import { esc, round } from "../core/html";
import { icon } from "../core/icons";
import { HeaterId, LIMITS, printer } from "../core/printer";
import { header } from "../core/ui";

/**
 * A value the keypad can edit. Reuse the screen for any numeric setting by
 * adding an entry here and linking to #/keypad?h=<key>&back=<route>.
 */
interface KeypadTarget {
    title: string;
    unit: string;
    min: number;
    max: number;
    context: () => string;
    initial: () => number;
    apply: (v: number) => void;
}

function heaterTarget(id: HeaterId, title: string): KeypadTarget {
    return {
        title,
        unit: "°C",
        min: LIMITS[id].min,
        max: LIMITS[id].max,
        context: () => {
            const h = printer.heaters[id];
            return `Currently ${Math.round(h.current)}° · target ${h.target > 0 ? h.target + "°" : "off"}`;
        },
        initial: () => printer.heaters[id].target || printer.heatMemory[id],
        apply: (v) => printer.setTarget(id, v),
    };
}

const TARGETS: Record<string, KeypadTarget> = {
    e0: heaterTarget("e0", "Nozzle 1 target"),
    e1: heaterTarget("e1", "Nozzle 2 target"),
    bed: heaterTarget("bed", "Bed target"),
};

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"];
const NUDGES: Array<[string, number]> = [
    ["−10", -10],
    ["−1", -1],
    ["+1", 1],
    ["+10", 10],
];
const MAX_DIGITS = 5;

export class KeypadScreen extends Screen<{ v: string }> {
    private target = TARGETS[this.params.get("h") || ""] || TARGETS.e0;

    protected initialState() {
        const t = TARGETS[this.params.get("h") || ""] || TARGETS.e0;
        return { v: String(t.initial()) };
    }

    private get num(): number {
        return parseFloat(this.state.v || "0") || 0;
    }

    actions = {
        key: (el: HTMLElement) => {
            const c = el.dataset.arg!;
            const v = this.state.v;
            if (c === "⌫") {
                this.setState({ v: v.length > 1 ? v.slice(0, -1) : "0" });
                return;
            }
            if (c === "." && v.includes(".")) return;
            const next = v === "0" && c !== "." ? c : v + c;
            if (next.replace(".", "").length <= MAX_DIGITS) this.setState({ v: next });
        },
        nudge: (el: HTMLElement) => {
            const d = Number(el.dataset.arg);
            this.setState({ v: String(Math.max(0, round(this.num + d, 1))) });
        },
        set: () => {
            this.target.apply(this.num);
            this.app.go(this.back("preheat"));
        },
    };

    render() {
        const t = this.target;
        const over = this.num > t.max || this.num < t.min;
        const hint = this.num > t.max
            ? `Above the ${t.max}${t.unit === "°C" ? "°" : " " + t.unit} limit`
            : `Allowed range ${t.min}–${t.max}${t.unit === "°C" ? "°" : " " + t.unit}`;
        return `
<div class="screen">
  ${header(t.title, this.back("preheat"), "", "close")}

  <div class="fill" style="background:var(--surface);border-radius:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px">
    <span style="font-size:13px;color:var(--muted)">${esc(t.context())}</span>
    <div style="display:flex;align-items:flex-start;gap:4px">
      <span class="mono" style="font-size:80px;line-height:1;color:var(--orange)">${esc(this.state.v)}</span>
      <span style="font-size:24px;font-weight:600;color:var(--muted);margin-top:8px">${esc(t.unit)}</span>
    </div>
    <span style="font-size:13px;color:${over ? "var(--red)" : "var(--muted)"}">${esc(hint)}</span>
  </div>

  <div class="grid-4">
    ${NUDGES.map(
        ([l, d]) =>
            `<button data-action="nudge" data-arg="${d}" style="height:48px;border:1px solid var(--line-strong);border-radius:14px;font-size:16px;font-weight:600;font-family:var(--font-mono)">${l}</button>`
    ).join("")}
  </div>

  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(4,64px);gap:8px">
    ${KEYS.map(
        (k) =>
            `<button data-action="key" data-arg="${k}" aria-label="${k === "⌫" ? "Delete" : k}" style="border-radius:16px;background:var(--surface-key);font-size:26px;font-weight:500;display:grid;place-items:center">${k}</button>`
    ).join("")}
  </div>

  <button class="btn btn-orange" data-action="set"${over ? " disabled" : ""}>${icon("check", 20)}Set target</button>
</div>`;
    }
}
