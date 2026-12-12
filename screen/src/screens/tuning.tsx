import { backOf, link, ScreenProps, toast } from "../core/app";
import { clamp, round } from "../core/html";
import { Icon } from "../core/icons";
import { printer } from "../core/printer";

interface Row {
    label: string;
    sub: () => string;
    color: string;
    step: number;
    min: number;
    max: number;
    unit: string;
    dp: number;
    get: () => number;
    set: (v: number) => void;
}

const ROWS: Row[] = [
    { label: "Print speed", sub: () => "Feed rate", color: "green", step: 5, min: 10, max: 300, unit: "%", dp: 0, get: () => printer.rates.speed, set: (v) => printer.setRate("speed", v) },
    { label: "Flow", sub: () => "Extrusion multiplier", color: "green", step: 1, min: 50, max: 200, unit: "%", dp: 0, get: () => printer.rates.flow, set: (v) => printer.setRate("flow", v) },
    { label: "Part fan", sub: () => "Cooling", color: "green", step: 10, min: 0, max: 100, unit: "%", dp: 0, get: () => printer.rates.fan, set: (v) => printer.setRate("fan", v) },
    {
        label: "Nozzle 1",
        sub: () => `Now ${Math.round(printer.heaters.e0.current)}°`,
        color: "orange",
        step: 5,
        min: 0,
        max: 300,
        unit: "°",
        dp: 0,
        get: () => printer.heaters.e0.target,
        set: (v) => printer.setTarget("e0", v),
    },
    {
        label: "Bed",
        sub: () => `Now ${Math.round(printer.heaters.bed.current)}°`,
        color: "blue",
        step: 5,
        min: 0,
        max: 120,
        unit: "°",
        dp: 0,
        get: () => printer.heaters.bed.target,
        set: (v) => printer.setTarget("bed", v),
    },
    { label: "Z offset", sub: () => "Babystep", color: "red", step: 0.02, min: -2, max: 2, unit: "", dp: 2, get: () => printer.zOffset, set: (v) => printer.babystep(v) },
];

function Stepper({ r }: { r: Row }) {
    const v = r.get();
    const set = (d: number) => r.set(round(clamp(v + d * r.step, r.min, r.max), 2));
    return (
        <div class="tune-row">
            <span class="dot" style={`background:var(--${r.color})`} />
            <span class="col" style="flex:1;gap:1px">
                <span style="font-size:15px;font-weight:600">{r.label}</span>
                <span class="micro opt">{r.sub()}</span>
            </span>
            <button class="step-btn sm" aria-label={`Lower ${r.label}`} disabled={v <= r.min} onClick={() => set(-1)}>
                <Icon name="minus" size={18} />
            </button>
            <span class="mono" style="width:78px;text-align:center;font-size:18px">
                {(r.dp && v > 0 ? "+" : "") + v.toFixed(r.dp) + r.unit}
            </span>
            <button class="step-btn sm" aria-label={`Raise ${r.label}`} disabled={v >= r.max} onClick={() => set(1)}>
                <Icon name="plus" size={18} />
            </button>
        </div>
    );
}

function SwitchTile({ label, sub, on, onClick }: { label: string; sub: string; on: boolean; onClick: () => void }) {
    return (
        <button class="tune-tile bg-surface" role="switch" aria-checked={on} style="justify-content:space-between" onClick={onClick}>
            <span class="col">
                <span style="font-size:14px;font-weight:600">{label}</span>
                <span class="micro">{sub}</span>
            </span>
            <span class={`switch xs${on ? " on" : ""}`} aria-hidden="true">
                <span />
            </span>
        </button>
    );
}

function reset() {
    printer.setRate("speed", 100);
    printer.setRate("flow", 100);
    printer.setRate("fan", 100);
    printer.babystep(0);
    const job = printer.job;
    if (job) {
        printer.setTarget("e0", job.startTargets.e0);
        printer.setTarget("bed", job.startTargets.bed);
    }
}

export function TuningScreen({ params }: ScreenProps) {
    const job = printer.job;
    const o = printer.options;
    return (
        <div class="screen">
            <div class="hdr">
                <a href={link(backOf(params, "printing"))} class="icon-btn" aria-label="Back">
                    <Icon name="back" />
                </a>
                <div class="col" style="flex:1;gap:1px">
                    <h1>Tune print</h1>
                    <span class="cap">{job ? `Applies live · ${Math.floor(job.progress * 100)}% done` : "Applies live · no print running"}</span>
                </div>
                <button class="text-btn" onClick={reset}>
                    Reset
                </button>
            </div>

            <div class="col" style="gap:8px">
                {ROWS.map((r) => (
                    <Stepper key={r.label} r={r} />
                ))}
            </div>

            <div class="fill" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:8px">
                <button
                    class="tune-tile bg-blue-tint"
                    onClick={() => {
                        printer.swapFilament();
                        toast("Filament change started (M600)");
                    }}
                >
                    <span class="chip-icon fill-blue">
                        <Icon name="shuffle" size={18} />
                    </span>
                    <span class="col">
                        <span style="font-size:14px;font-weight:600">Swap filament</span>
                        <span class="micro">Pause &amp; change</span>
                    </span>
                </button>
                <a class="tune-tile bg-orange-tint" href={link("console", { back: "tuning" })}>
                    <span class="chip-icon fill-orange">
                        <Icon name="terminal" size={18} />
                    </span>
                    <span class="col">
                        <span style="font-size:14px;font-weight:600">G-code</span>
                        <span class="micro">Send a command</span>
                    </span>
                </a>
                <SwitchTile label="Auto-off" sub="Needs power module" on={o.autoOff} onClick={() => printer.setOption("autoOff", !o.autoOff)} />
                <SwitchTile label="Autosave" sub="Resume after outage" on={o.autosave} onClick={() => printer.setAutosave(!o.autosave)} />
            </div>
        </div>
    );
}
