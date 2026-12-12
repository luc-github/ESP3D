import { Screen } from "../core/app";
import { icon } from "../core/icons";
import { printer } from "../core/printer";
import { header, progressBar, segmented } from "../core/ui";

type Ext = "e0" | "e1";

const LENGTHS = [1, 5, 10, 50];
/** mm/min for each speed (TS35 Low / Medium / High) */
const SPEEDS: Record<string, number> = { Slow: 60, Normal: 180, Fast: 600 };
const LOAD_LENGTH = 100;

interface State {
    e: Ext;
    len: number;
    speed: string;
}

export class FilamentScreen extends Screen<State> {
    protected initialState(): State {
        return { e: "e0", len: 10, speed: "Normal" };
    }

    actions = {
        pickE: (el: HTMLElement) => this.setState({ e: el.dataset.arg as Ext }),
        len: (el: HTMLElement) => this.setState({ len: Number(el.dataset.arg) }),
        speed: (el: HTMLElement) => this.setState({ speed: el.dataset.arg! }),
        heat: () => printer.setHeaterOn(this.state.e, true),
        load: () => {
            printer.loadFilament(this.state.e);
            this.app.toast(`Loading ${LOAD_LENGTH} mm`);
        },
        unload: () => {
            printer.unloadFilament(this.state.e);
            this.app.toast(`Unloading ${LOAD_LENGTH} mm`);
        },
        extrude: () => printer.extrude(this.state.e, this.state.len, SPEEDS[this.state.speed]),
        retract: () => printer.extrude(this.state.e, -this.state.len, SPEEDS[this.state.speed]),
    };

    render() {
        const s = this.state;
        const h = printer.heaters[s.e];
        const minT = printer.machine.extrudeMinTemp;
        const ready = printer.canExtrude(s.e);
        const heating = h.target >= minT;
        const now = Math.round(h.current);
        const goal = h.target > 0 ? h.target : minT;
        const pct = Math.min(100, Math.round((h.current / goal) * 100));
        const note = ready
            ? ["var(--green)", "Hot enough to extrude"]
            : heating
              ? ["var(--orange)", `Heating — extrusion unlocks at ${minT}°`]
              : ["var(--muted)", `Nozzle is cold — heat it to at least ${minT}° to extrude`];
        const dis = ready ? "" : " disabled";

        return `
<div class="screen">
  ${header(
      "Filament",
      "main",
      segmented(
          [
              { label: "E1", value: "e0" },
              { label: "E2", value: "e1" },
          ],
          s.e,
          "pickE",
          "",
          "--seg-h:36px"
      )
  )}

  <div class="card" style="gap:10px">
    <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px">
      <span style="font-size:14px;font-weight:600">Nozzle ${s.e === "e0" ? 1 : 2}</span>
      <span class="mono" style="font-size:20px;color:var(--orange)">${now}° <span style="color:var(--muted);font-size:14px">/ ${h.target > 0 ? h.target + "°" : "off"}</span></span>
    </div>
    ${progressBar(pct, "var(--orange)")}
    <div style="display:flex;align-items:center;gap:8px;min-height:18px">
      <span style="flex:1;font-size:12px;color:${note[0]}">${note[1]}</span>
      ${!heating ? `<button data-action="heat" style="height:30px;padding:0 10px;border-radius:10px;background:var(--orange-tint-2);color:var(--orange);font-size:12px;font-weight:600;display:flex;align-items:center;gap:4px">${icon("thermometer", 14)}Heat to ${printer.heatMemory[s.e]}°</button>` : ""}
    </div>
  </div>

  <div class="fill grid-2" style="gap:12px">
    <button data-action="load"${dis} style="border-radius:24px;background:var(--blue);color:var(--on-blue);display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;padding:18px;text-align:left">
      <span style="width:52px;height:52px;border-radius:16px;background:var(--on-blue);color:var(--blue);display:grid;place-items:center">${icon("load", 26)}</span>
      <span class="col" style="gap:4px"><span style="font-size:20px;font-weight:700">Load</span><span class="opt" style="font-size:13px;font-weight:500">Feeds ${LOAD_LENGTH} mm into the nozzle</span></span>
    </button>
    <button data-action="unload"${dis} style="border-radius:24px;background:var(--surface);display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;padding:18px;text-align:left">
      <span style="width:52px;height:52px;border-radius:16px;background:var(--blue-tint-2);color:var(--blue);display:grid;place-items:center">${icon("unload", 26)}</span>
      <span class="col" style="gap:4px"><span style="font-size:20px;font-weight:700">Unload</span><span class="opt" style="font-size:13px;color:var(--muted);font-weight:500">Retracts ${LOAD_LENGTH} mm out of the hotend</span></span>
    </button>
  </div>

  <div class="card" style="gap:10px">
    <span class="card-title">Manual extrude</span>
    <div style="display:flex;align-items:center;gap:10px">
      <span class="cap" style="width:52px">Length</span>
      ${segmented(LENGTHS.map((v) => ({ label: `${v} mm`, value: String(v) })), String(s.len), "len", "on-bg", "flex:1;padding:4px")}
    </div>
    <div style="display:flex;align-items:center;gap:10px">
      <span class="cap" style="width:52px">Speed</span>
      ${segmented(Object.keys(SPEEDS).map((v) => ({ label: v, value: v })), s.speed, "speed", "on-bg", "flex:1")}
    </div>
    <div class="grid-2" style="margin-top:2px">
      <button class="btn btn-sm btn-outline" data-action="retract"${dis}>${icon("arrowUp", 18)}Retract</button>
      <button class="btn btn-sm btn-orange" style="font-size:15px" data-action="extrude"${dis}>${icon("arrowDown", 18)}Extrude</button>
    </div>
    <span class="cap" style="text-align:center">Extruded this session: <span style="font-family:var(--font-mono);color:var(--text)">${printer.extrudedSession} mm</span></span>
  </div>
</div>`;
    }
}
