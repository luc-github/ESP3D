import { link, Screen } from "../core/app";
import { icon } from "../core/icons";
import { Axis, printer } from "../core/printer";
import { header } from "../core/ui";

const AXES: Array<[Axis, string]> = [
    ["x", "var(--green)"],
    ["y", "var(--orange)"],
    ["z", "var(--blue)"],
];

function state(triggered: boolean, style = "") {
    return triggered
        ? `<span class="es es-on"${style ? ` style="${style}"` : ""}><span class="dot" style="background:var(--on-orange)"></span>Triggered</span>`
        : `<span class="es"${style ? ` style="${style}"` : ""}><span class="dot" style="background:var(--disabled)"></span>Open</span>`;
}

export class EndstopsScreen extends Screen {
    private timer = 0;

    /** Poll the switches (M119) every second while the screen is open. */
    mount() {
        this.timer = window.setInterval(() => printer.pollEndstops(), 1000);
    }

    unmount() {
        window.clearInterval(this.timer);
    }

    render() {
        const es = printer.endstops();
        return `
<div class="screen">
  ${header("Endstops", this.back("tools"), `<span class="pill" style="background:var(--green-tint);color:var(--green);font-weight:600;gap:6px"><span class="dot live" style="background:var(--green)"></span>Live · 1 s</span>`)}

  <div class="fill" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px">
    <div class="card">
      <div style="display:flex;gap:8px;padding-left:52px" class="cap"><span style="flex:1;text-align:center">MIN</span><span style="flex:1;text-align:center">MAX</span></div>
      ${AXES.map(
          ([a, color]) =>
              `<div style="display:flex;align-items:center;gap:8px"><span style="width:44px;font-size:20px;font-weight:700;color:${color}">${a.toUpperCase()}</span>${state(es[a][0])}${state(es[a][1])}</div>`
      ).join("")}
    </div>

    <div class="card">
      <span class="card-title">Filament runout sensors</span>
      ${printer.runout
          .map(
              (t, i) =>
                  `<div style="display:flex;align-items:center;gap:8px"><span style="flex:1;font-size:14px;color:var(--text-2)">Sensor ${i + 1}</span>${state(t, "flex:none;width:140px")}</div>`
          )
          .join("")}
    </div>

    <div class="tip">
      <span class="chip-icon" style="background:var(--blue-tint-2);color:var(--blue)">${icon("info", 18)}</span>
      <span>Press each switch by hand. Its box should turn orange; if a different one lights up, the wiring or the MIN/MAX setting is swapped.</span>
    </div>
  </div>

  <a href="${link("settings", { back: "endstops" })}" class="btn btn-sm btn-secondary">${icon("sliders", 18)}Endstop setup (MIN / MAX)</a>
</div>`;
    }
}
