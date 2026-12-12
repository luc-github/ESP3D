import { useState } from "preact/hooks";
import { backOf, go, ScreenProps } from "../core/app";
import { round } from "../core/html";
import { Icon } from "../core/icons";
import { HeaterId, LIMITS, printer } from "../core/printer";
import { Header } from "../core/ui";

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
        unit: "°",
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

export function KeypadScreen({ params }: ScreenProps) {
    const t = TARGETS[params.get("h") || ""] || TARGETS.e0;
    const back = backOf(params, "preheat");
    const [v, setV] = useState(() => String(t.initial()));
    const num = parseFloat(v) || 0;
    const bad = num > t.max || num < t.min;
    const unit = t.unit === "°" ? "°C" : t.unit;

    const key = (c: string) => {
        if (c === "⌫") return setV(v.length > 1 ? v.slice(0, -1) : "0");
        if (c === "." && v.includes(".")) return;
        const next = v === "0" && c !== "." ? c : v + c;
        if (next.replace(".", "").length <= MAX_DIGITS) setV(next);
    };

    return (
        <div class="screen">
            <Header title={t.title} back={back} close />

            <div class="fill" style="background:var(--surface);border-radius:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px">
                <span style="font-size:13px;color:var(--muted)">{t.context()}</span>
                <div style="display:flex;align-items:flex-start;gap:4px">
                    <span class="mono" style="font-size:80px;line-height:1;color:var(--orange)">
                        {v}
                    </span>
                    <span style="font-size:24px;font-weight:600;color:var(--muted);margin-top:8px">{unit}</span>
                </div>
                <span style={`font-size:13px;color:${bad ? "var(--red)" : "var(--muted)"}`}>
                    {num > t.max ? `Above the ${t.max}${t.unit} limit` : `Allowed range ${t.min}–${t.max}${t.unit}`}
                </span>
            </div>

            <div class="grid-4">
                {NUDGES.map(([l, d]) => (
                    <button
                        key={l}
                        onClick={() => setV(String(Math.max(0, round(num + d, 1))))}
                        style="height:48px;border:1px solid var(--line-strong);border-radius:14px;font-size:16px;font-weight:600;font-family:var(--font-mono)"
                    >
                        {l}
                    </button>
                ))}
            </div>

            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(4,64px);gap:8px">
                {KEYS.map((k) => (
                    <button
                        key={k}
                        aria-label={k === "⌫" ? "Delete" : k}
                        onClick={() => key(k)}
                        style="border-radius:16px;background:var(--surface-key);font-size:26px;font-weight:500;display:grid;place-items:center"
                    >
                        {k}
                    </button>
                ))}
            </div>

            <button
                class="btn btn-orange"
                disabled={bad}
                onClick={() => {
                    t.apply(num);
                    go(back);
                }}
            >
                <Icon name="check" size={20} />
                Set target
            </button>
        </div>
    );
}
