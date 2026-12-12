import { link, Screen } from "../core/app";
import { clamp, round } from "../core/html";
import { icon } from "../core/icons";
import { printer } from "../core/printer";

interface Row {
    key: string;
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
    {
        key: "speed", label: "Print speed", sub: () => "Feed rate", color: "var(--green)",
        step: 5, min: 10, max: 300, unit: "%", dp: 0,
        get: () => printer.rates.speed, set: (v) => printer.setRate("speed", v),
    },
    {
        key: "flow", label: "Flow", sub: () => "Extrusion multiplier", color: "var(--green)",
        step: 1, min: 50, max: 200, unit: "%", dp: 0,
        get: () => printer.rates.flow, set: (v) => printer.setRate("flow", v),
    },
    {
        key: "fan", label: "Part fan", sub: () => "Cooling", color: "var(--green)",
        step: 10, min: 0, max: 100, unit: "%", dp: 0,
        get: () => printer.rates.fan, set: (v) => printer.setRate("fan", v),
    },
    {
        key: "noz", label: "Nozzle 1", sub: () => `Now ${Math.round(printer.heaters.e0.current)}°`, color: "var(--orange)",
        step: 5, min: 0, max: 300, unit: "°", dp: 0,
        get: () => printer.heaters.e0.target, set: (v) => printer.setTarget("e0", v),
    },
    {
        key: "bed", label: "Bed", sub: () => `Now ${Math.round(printer.heaters.bed.current)}°`, color: "var(--blue)",
        step: 5, min: 0, max: 120, unit: "°", dp: 0,
        get: () => printer.heaters.bed.target, set: (v) => printer.setTarget("bed", v),
    },
    {
        key: "z", label: "Z offset", sub: () => "Babystep", color: "var(--red)",
        step: 0.02, min: -2, max: 2, unit: "", dp: 2,
        get: () => printer.zOffset, set: (v) => printer.babystep(v),
    },
];

function smallToggle(on: boolean) {
    return `<span class="switch xs${on ? " on" : ""}" aria-hidden="true"><span></span></span>`;
}

export class TuningScreen extends Screen {
    actions = {
        step: (el: HTMLElement) => {
            const [key, dir] = el.dataset.arg!.split(":");
            const r = ROWS.find((x) => x.key === key);
            if (!r) return;
            r.set(round(clamp(r.get() + Number(dir) * r.step, r.min, r.max), 2));
        },
        reset: () => {
            const job = printer.job;
            printer.setRate("speed", 100);
            printer.setRate("flow", 100);
            printer.setRate("fan", 100);
            printer.babystep(0);
            if (job) {
                printer.setTarget("e0", job.startTargets.e0);
                printer.setTarget("bed", job.startTargets.bed);
            }
        },
        swap: () => {
            printer.swapFilament();
            this.app.toast("Filament change started (M600)");
        },
        autoOff: () => printer.setOption("autoOff", !printer.options.autoOff),
        autosave: () => printer.setAutosave(!printer.options.autosave),
    };

    private row(r: Row): string {
        const v = r.get();
        const value = (r.key === "z" && v > 0 ? "+" : "") + v.toFixed(r.dp) + r.unit;
        return `<div style="height:62px;background:var(--surface);border-radius:18px;padding:0 8px 0 14px;display:flex;align-items:center;gap:10px" class="tune-row">
      <span class="dot" style="background:${r.color}"></span>
      <span class="col" style="flex:1;gap:1px"><span style="font-size:15px;font-weight:600">${r.label}</span><span class="micro opt">${r.sub()}</span></span>
      <button class="step-btn sm" data-action="step" data-arg="${r.key}:-1" aria-label="Lower ${r.label}"${v <= r.min ? " disabled" : ""}>${icon("minus", 18)}</button>
      <span class="mono" style="width:78px;text-align:center;font-size:18px">${value}</span>
      <button class="step-btn sm" data-action="step" data-arg="${r.key}:1" aria-label="Raise ${r.label}"${v >= r.max ? " disabled" : ""}>${icon("plus", 18)}</button>
    </div>`;
    }

    render() {
        const job = printer.job;
        const sub = job ? `Applies live · ${Math.floor(job.progress * 100)}% done` : "Applies live · no print running";
        const o = printer.options;
        return `
<div class="screen">
  <div class="hdr">
    <a href="${link(this.back("printing"))}" class="icon-btn" aria-label="Back">${icon("back")}</a>
    <div class="col" style="flex:1;gap:1px">
      <h1 style="font-size:22px;font-weight:700">Tune print</h1>
      <span class="cap">${sub}</span>
    </div>
    <button class="text-btn" data-action="reset">Reset</button>
  </div>

  <div class="col" style="gap:8px">
    ${ROWS.map((r) => this.row(r)).join("")}
  </div>

  <div class="fill" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:8px">
    <button class="tune-tile bg-blue-tint" data-action="swap">
      <span class="chip-icon fill-blue">${icon("shuffle", 18)}</span>
      <span class="col"><span style="font-size:14px;font-weight:600">Swap filament</span><span class="micro">Pause &amp; change</span></span>
    </button>
    <a class="tune-tile bg-orange-tint" href="${link("console", { back: "tuning" })}">
      <span class="chip-icon fill-orange">${icon("terminal", 18)}</span>
      <span class="col"><span style="font-size:14px;font-weight:600">G-code</span><span class="micro">Send a command</span></span>
    </a>
    <button class="tune-tile bg-surface" data-action="autoOff" role="switch" aria-checked="${o.autoOff}" style="justify-content:space-between">
      <span class="col"><span style="font-size:14px;font-weight:600">Auto-off</span><span class="micro">Needs power module</span></span>
      ${smallToggle(o.autoOff)}
    </button>
    <button class="tune-tile bg-surface" data-action="autosave" role="switch" aria-checked="${o.autosave}" style="justify-content:space-between">
      <span class="col"><span style="font-size:14px;font-weight:600">Autosave</span><span class="micro">Resume after outage</span></span>
      ${smallToggle(o.autosave)}
    </button>
  </div>
</div>`;
    }
}
