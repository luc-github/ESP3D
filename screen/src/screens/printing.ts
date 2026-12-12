import { link, Screen } from "../core/app";
import { duration, esc, hms } from "../core/html";
import { icon, IconName } from "../core/icons";
import { Heater, printer } from "../core/printer";
import { header } from "../core/ui";

const RING = 2 * Math.PI * 86;

function tempCell(label: string, h: Heater, color: string) {
    const on = h.target > 0;
    return `<div style="background:var(--surface);border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:2px">
      <span class="micro">${label}</span>
      <span class="mono" style="font-size:20px;color:${on ? color : "var(--muted)"}">${Math.round(h.current)}°</span>
      <span class="micro">${on ? `of ${h.target}°` : "off"}</span>
    </div>`;
}

function rateCell(label: string, value: number, ic: IconName) {
    return `<div style="background:var(--surface);border-radius:18px;padding:12px;display:flex;align-items:center;gap:8px">
      ${icon(ic, 20, "color:var(--muted)")}
      <span class="col"><span class="micro">${label}</span><span class="mono" style="font-size:16px">${value}%</span></span>
    </div>`;
}

export class PrintingScreen extends Screen {
    actions = {
        toggle: () => (printer.job?.status === "paused" ? printer.resume() : printer.pause()),
        stop: async () => {
            const ok = await this.app.confirm({
                title: "Stop this print?",
                body: "The print cannot be resumed after it is stopped.",
                confirmLabel: "Stop print",
                danger: true,
            });
            if (ok) printer.stop();
        },
    };

    render() {
        const job = printer.job;
        if (!job) {
            return `
<div class="screen">
  ${header("Printing", "main")}
  <div class="fill card" style="align-items:center;justify-content:center;text-align:center;color:var(--muted)">
    ${icon("printer", 40)}
    <span style="font-size:17px;font-weight:600;color:var(--text)">No print running</span>
    <span style="font-size:14px">Choose a file to start one</span>
  </div>
  <a href="${link("files")}" class="btn btn-red">${icon("printer", 20)}Choose a file</a>
</div>`;
        }
        const paused = job.status === "paused";
        const accent = paused ? "var(--orange)" : "var(--green)";
        const pct = Math.floor(job.progress * 100);
        const h = printer.heaters;
        const r = printer.rates;
        const o = printer.options;
        const pill = (on: boolean, ic: IconName, label: string) =>
            `<span class="pill${on ? " on" : ""}">${icon(ic, 14)}${label}</span>`;

        return `
<div class="screen">
  <div class="hdr">
    <div class="col" style="flex:1;gap:2px">
      <span style="font-size:13px;font-weight:600;color:${accent}">${paused ? "Paused" : "Printing"}</span>
      <h1 style="font-size:22px;font-weight:700" class="ellipsis">${esc(job.file.name)}</h1>
    </div>
    ${pill(o.autosave, "save", "Autosave")}
    ${pill(o.autoOff, "power", "Auto-off")}
  </div>

  <div class="fill" style="background:var(--surface);border-radius:24px;padding:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px">
    <div class="ring">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="86" stroke="var(--surface-3)" stroke-width="14"/>
        <circle cx="100" cy="100" r="86" stroke="${accent}" stroke-width="14" opacity="${job.progress < 0.005 ? 0 : 1}" stroke-dasharray="${(job.progress * RING).toFixed(1)} ${RING.toFixed(1)}" transform="rotate(-90 100 100)"/>
      </svg>
      <div class="ring-label">
        <span class="mono" style="font-size:52px;line-height:1">${pct}<span style="font-size:24px;color:var(--muted)">%</span></span>
        <span style="font-size:13px;color:var(--muted)">Layer ${printer.layerOf(job)} of ${job.file.layers ?? 1}</span>
      </div>
    </div>
    <div class="grid-3" style="align-self:stretch">
      <div style="display:flex;flex-direction:column;align-items:center;gap:2px"><span class="micro">Elapsed</span><span class="mono" style="font-size:16px">${hms(job.elapsed)}</span></div>
      <div style="display:flex;flex-direction:column;align-items:center;gap:2px;border-left:1px solid var(--line);border-right:1px solid var(--line)"><span class="micro">Remaining</span><span class="mono" style="font-size:16px;color:var(--green)">~${duration(printer.remaining(job))}</span></div>
      <div style="display:flex;flex-direction:column;align-items:center;gap:2px"><span class="micro">Z height</span><span class="mono" style="font-size:16px">${printer.pos.z.toFixed(2)}</span></div>
    </div>
  </div>

  <a href="${link("tuning")}" class="grid-3">
    ${tempCell("Nozzle 1", h.e0, "var(--orange)")}
    ${tempCell("Nozzle 2", h.e1, "var(--orange)")}
    ${tempCell("Bed", h.bed, "var(--blue)")}
  </a>

  <a href="${link("tuning")}" class="grid-3">
    ${rateCell("Speed", r.speed, "gauge")}
    ${rateCell("Flow", r.flow, "droplet")}
    ${rateCell("Fan", r.fan, "fan")}
  </a>

  <div style="display:flex;gap:8px">
    <button data-action="stop" aria-label="Stop print" style="width:64px;height:64px;border-radius:20px;background:var(--red-tint);color:var(--red);display:grid;place-items:center">${icon("stop", 24)}</button>
    <button data-action="toggle" style="flex:1;height:64px;border-radius:20px;background:${paused ? "var(--green)" : "var(--text)"};color:var(--bg);font-size:18px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:10px">
      ${paused ? icon("play") : icon("pause")}${paused ? "Resume" : "Pause"}
    </button>
    <a href="${link("tuning")}" aria-label="Tune" style="width:64px;height:64px;border-radius:20px;background:var(--surface-2);display:grid;place-items:center">${icon("sliders")}</a>
  </div>
</div>`;
    }
}
