import { link, Screen } from "../core/app";
import { duration, esc } from "../core/html";
import { icon, IconName } from "../core/icons";
import { Heater, printer } from "../core/printer";
import { progressBar } from "../core/ui";

interface Tile {
    route: string;
    label: string;
    sub: string;
    icon: IconName;
    accent: "green" | "orange" | "blue";
}

const TILES: Tile[] = [
    { route: "preheat", label: "Preheat", sub: "Nozzle & bed", icon: "thermometer", accent: "green" },
    { route: "motion", label: "Motion", sub: "Jog & home axes", icon: "move", accent: "orange" },
    { route: "filament", label: "Filament", sub: "Load / unload", icon: "spool", accent: "blue" },
    { route: "tools", label: "Tools", sub: "Level, endstops, G-code", icon: "wrench", accent: "blue" },
    { route: "network", label: "Wi-Fi", sub: "Remote control", icon: "wifi", accent: "green" },
    { route: "settings", label: "Settings", sub: "Sound, language, save", icon: "sliders", accent: "orange" },
];

function tempCell(label: string, h: Heater, color: string) {
    return `<div class="col" style="gap:4px">
      <span class="cap">${label}</span>
      <span class="mono" style="font-size:28px;color:${color}">${Math.round(h.current)}°</span>
      <span class="cap">${h.target > 0 ? `→ ${h.target}°` : "target off"}</span>
    </div>`;
}

export class MainScreen extends Screen {
    actions = {
        homeAll: () => printer.home(),
        coolDown: () => {
            printer.coolDown();
            this.app.toast("Heaters off");
        },
        motorsOff: () => {
            printer.motorsOff();
            this.app.toast("Motors off");
        },
    };

    private title(): string {
        const job = printer.job;
        if (job) {
            const pct = Math.floor(job.progress * 100);
            return job.status === "paused" ? `Paused ${pct}%` : `Printing ${pct}%`;
        }
        return printer.isHeating() ? "Heating" : "Ready to print";
    }

    private printCard(): string {
        const job = printer.job;
        if (!job) {
            return `<a href="${link("files")}" style="display:flex;align-items:center;justify-content:space-between;height:80px;padding:0 20px;border-radius:22px;background:var(--red);color:var(--on-red)">
    <div class="col" style="gap:4px">
      <span style="font-size:24px;font-weight:700;letter-spacing:-0.02em">Print</span>
      <span style="font-size:14px;font-weight:500">Choose a file from SD or USB</span>
    </div>
    <span style="width:52px;height:52px;border-radius:16px;background:var(--on-red);color:var(--red);display:grid;place-items:center">${icon("printer", 26)}</span>
  </a>`;
        }
        const pct = Math.floor(job.progress * 100);
        const paused = job.status === "paused";
        const color = paused ? "var(--orange)" : "var(--green)";
        return `<a href="${link("printing")}" style="display:flex;flex-direction:column;justify-content:center;gap:10px;height:80px;padding:0 16px;border-radius:22px;background:var(--surface);border:1px solid ${paused ? "rgba(245,165,36,.4)" : "rgba(52,199,123,.35)"}">
    <div style="display:flex;align-items:center;gap:10px">
      <span style="color:${color}">${icon(paused ? "pause" : "printer", 20)}</span>
      <span class="ellipsis" style="flex:1;font-size:15px;font-weight:600">${esc(job.file.name)}</span>
      <span class="cap">${paused ? "Paused" : `~${duration(printer.remaining(job))} left`}</span>
      <span class="mono" style="font-size:18px;color:${color}">${pct}%</span>
    </div>
    ${progressBar(job.progress * 100, color)}
  </a>`;
    }

    render() {
        const h = printer.heaters;
        const wifiColor = printer.wifi.connected ? "var(--green)" : "var(--muted)";
        return `
<div class="screen">
  <div class="hdr" style="justify-content:space-between">
    <div class="col" style="gap:2px">
      <span style="font-size:13px;color:var(--muted);font-weight:500">${esc(printer.machine.model)} · ${esc(printer.machine.firmware)}</span>
      <h1 style="font-size:24px;font-weight:700;letter-spacing:-0.02em">${esc(this.title())}</h1>
    </div>
    <a href="${link("network")}" class="icon-btn" aria-label="Wi-Fi" style="color:${wifiColor}">${icon("wifi")}</a>
  </div>

  <a href="${link("preheat")}" class="card temps3" style="padding:16px;gap:8px">
    ${tempCell("Nozzle 1", h.e0, "var(--orange)")}
    ${tempCell("Nozzle 2", h.e1, "var(--orange)")}
    ${tempCell("Bed", h.bed, "var(--blue)")}
  </a>

  ${this.printCard()}

  <div class="fill" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));gap:12px">
    ${TILES.map(
        (t) => `<a href="${link(t.route)}" class="tile bg-${t.accent}-tint">
      <span class="chip-icon fill-${t.accent}" style="width:36px;height:36px;border-radius:11px">${icon(t.icon)}</span>
      <span class="tile-text"><span class="tile-label">${t.label}</span><span class="cap opt">${esc(t.sub)}</span></span>
    </a>`
    ).join("")}
  </div>

  <div class="grid-3">
    <button class="quick-btn" data-action="homeAll">${icon("home", 18)}Home all</button>
    <button class="quick-btn" data-action="coolDown">${icon("snowflake", 18)}Cool down</button>
    <button class="quick-btn" data-action="motorsOff">${icon("power", 18)}Motors off</button>
  </div>
</div>`;
    }
}
