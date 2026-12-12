import { link, Screen } from "../core/app";
import { cls } from "../core/html";
import { icon } from "../core/icons";
import { HeaterId, LIMITS, PRESETS, printer } from "../core/printer";
import { header, segmented, toggle } from "../core/ui";

const CHART_W = 320;
const CHART_H = 150;
const CHART_MAX = 272; // degrees at the top of the chart

const y = (t: number) => (CHART_H - (t * CHART_H) / CHART_MAX).toFixed(1);

function line(values: number[]): string {
    const n = values.length;
    return values
        .map((v, i) => `${i === 0 ? "M" : "L"}${((i / (n - 1)) * CHART_W).toFixed(1)} ${y(v)}`)
        .join("");
}

export class PreheatScreen extends Screen<{ e: "e0" | "e1" }> {
    protected initialState() {
        return { e: "e0" as const };
    }

    actions = {
        coolDown: () => printer.coolDown(),
        preset: (el: HTMLElement) => {
            const p = PRESETS.find((x) => x.name === el.dataset.arg);
            if (!p) return;
            printer.setTarget(this.state.e, p.nozzle);
            printer.setTarget("bed", p.bed);
        },
        pickE: (el: HTMLElement) => this.setState({ e: el.dataset.arg as "e0" | "e1" }),
        toggle: (el: HTMLElement) => {
            const id = el.dataset.arg as HeaterId;
            printer.setHeaterOn(id, printer.heaters[id].target === 0);
        },
        step: (el: HTMLElement) => {
            const [id, d] = el.dataset.arg!.split(":") as [HeaterId, string];
            const h = printer.heaters[id];
            if (h.target > 0) printer.setTarget(id, h.target + Number(d));
            else printer.setMemory(id, printer.heatMemory[id] + Number(d));
        },
        heatAll: () => {
            printer.setHeaterOn(this.state.e, true);
            printer.setHeaterOn("bed", true);
        },
    };

    private heaterControls(id: HeaterId, color: string) {
        const h = printer.heaters[id];
        const on = h.target > 0;
        const shown = on ? h.target : printer.heatMemory[id];
        const name = id === "bed" ? "bed" : "nozzle";
        const atMin = shown <= LIMITS[id].min;
        const atMax = shown >= LIMITS[id].max;
        return `<div style="display:flex;align-items:center;gap:10px">
      <div class="col" style="flex:1">
        <span class="cap">Now</span>
        <span class="mono" style="font-size:26px;color:${color}">${Math.round(h.current)}°</span>
      </div>
      <button class="step-btn" data-action="step" data-arg="${id}:-5" aria-label="Lower ${name} target"${atMin ? " disabled" : ""}>${icon("minus", 20)}</button>
      <a href="${link("keypad", { h: id, back: "preheat" })}" style="width:92px;height:48px;border-radius:14px;border:1.5px solid ${color};display:flex;flex-direction:column;align-items:center;justify-content:center">
        <span style="font-size:10px;color:var(--muted);line-height:1">TARGET</span>
        <span class="mono" style="font-size:20px;line-height:1.2;${on ? "" : "opacity:.45"}">${shown}°</span>
      </a>
      <button class="step-btn" data-action="step" data-arg="${id}:5" aria-label="Raise ${name} target"${atMax ? " disabled" : ""}>${icon("plus", 20)}</button>
    </div>`;
    }

    render() {
        const e = this.state.e;
        const noz = printer.heaters[e];
        const bed = printer.heaters.bed;
        const activePreset = PRESETS.find((p) => noz.target === p.nozzle && bed.target === p.bed);
        const anyOn = noz.target > 0 || bed.target > 0;
        const heatLabel = anyOn ? `Heating to ${noz.target}° / ${bed.target}°` : "Start heating";

        return `
<div class="screen">
  ${header("Preheat", "main", `<button class="text-btn" data-action="coolDown" style="color:var(--blue)">${icon("snowflake", 18)}Cool down</button>`)}

  <div class="grid-3">
    ${PRESETS.map((p) => {
        const on = activePreset === p;
        return `<button data-action="preset" data-arg="${p.name}" style="height:56px;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;${on ? "background:var(--orange);color:var(--on-orange)" : "background:var(--surface);border:1px solid var(--line)"}">
        <span style="font-size:15px;font-weight:700">${p.name}</span>
        <span style="font-size:12px;font-family:var(--font-mono);opacity:.8">${p.nozzle}° / ${p.bed}°</span>
      </button>`;
    }).join("")}
  </div>

  <div class="fill card" style="gap:8px">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <span style="font-size:13px;color:var(--muted);font-weight:500">Last 5 minutes</span>
      <span style="display:flex;gap:12px" class="cap">
        <span style="display:flex;align-items:center;gap:5px"><span style="width:10px;height:3px;border-radius:2px;background:var(--orange)"></span>Nozzle ${e === "e0" ? 1 : 2}</span>
        <span style="display:flex;align-items:center;gap:5px"><span style="width:10px;height:3px;border-radius:2px;background:var(--blue)"></span>Bed</span>
      </span>
    </div>
    <svg viewBox="0 0 ${CHART_W} ${CHART_H}" preserveAspectRatio="none" style="flex:1;min-height:0;width:100%" role="img" aria-label="Temperature history of the last 5 minutes">
      <path d="M0 37.5H320M0 75H320M0 112.5H320" stroke="#232831" stroke-width="1" vector-effect="non-scaling-stroke"/>
      ${noz.target > 0 ? `<path d="M0 ${y(noz.target)}H320" stroke="#F5A524" stroke-width="1.5" stroke-dasharray="4 5" opacity=".6" vector-effect="non-scaling-stroke"/>` : ""}
      ${bed.target > 0 ? `<path d="M0 ${y(bed.target)}H320" stroke="#5B9BFF" stroke-width="1.5" stroke-dasharray="4 5" opacity=".6" vector-effect="non-scaling-stroke"/>` : ""}
      <path d="${line(printer.history[e])}" stroke="#F5A524" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
      <path d="${line(printer.history.bed)}" stroke="#5B9BFF" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
    </svg>
  </div>

  <div class="card">
    <div style="display:flex;align-items:center;gap:10px">
      <span style="font-size:16px;font-weight:600">Nozzle</span>
      ${segmented(
          [
              { label: "E1", value: "e0" },
              { label: "E2", value: "e1" },
          ],
          e,
          "pickE",
          cls("on-bg"),
          "padding:3px;border-radius:10px"
      )}
      <span class="spacer"></span>
      ${toggle(noz.target > 0, "toggle", "Nozzle heater", "", e)}
    </div>
    ${this.heaterControls(e, "var(--orange)")}
  </div>

  <div class="card">
    <div style="display:flex;align-items:center;gap:10px">
      <span style="font-size:16px;font-weight:600;flex:1">Bed</span>
      ${toggle(bed.target > 0, "toggle", "Bed heater", "", "bed")}
    </div>
    ${this.heaterControls("bed", "var(--blue)")}
  </div>

  <button class="btn btn-orange" data-action="heatAll">${icon("thermometer", 20)}${heatLabel}</button>
</div>`;
    }
}
