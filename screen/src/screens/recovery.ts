import { link, Screen } from "../core/app";
import { esc, hms } from "../core/html";
import { icon } from "../core/icons";
import { printer } from "../core/printer";
import { header, progressBar, stat } from "../core/ui";

export class RecoveryScreen extends Screen {
    actions = {
        resume: () => {
            printer.resumeRecovery();
            this.app.go("printing");
        },
        discard: async () => {
            const ok = await this.app.confirm({
                title: "Discard the unfinished print?",
                body: "The saved position is deleted and the print cannot be resumed.",
                confirmLabel: "Discard",
                danger: true,
            });
            if (!ok) return;
            printer.discardRecovery();
            this.app.go("main");
        },
    };

    render() {
        const r = printer.recovery;
        const back = this.back("main");
        if (!r) {
            return `
<div class="screen">
  ${header("Recovery", back)}
  <div class="fill card" style="align-items:center;justify-content:center;text-align:center;color:var(--muted)">
    ${icon("history", 40)}
    <span style="font-size:17px;font-weight:600;color:var(--text)">No unfinished print</span>
    <span style="font-size:14px;max-width:280px;line-height:1.45">After a power loss the last job shows up here so you can pick it up again.</span>
  </div>
</div>`;
        }
        const pct = Math.floor(r.progress * 100);
        return `
<div class="screen">
  ${header("Recovery", back)}

  <div class="fill" style="display:flex;flex-direction:column;justify-content:center;gap:16px">
    <div style="display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center">
      <span style="width:84px;height:84px;border-radius:42px;background:var(--orange-tint-2);color:var(--orange);display:grid;place-items:center">${icon("zap", 40)}</span>
      <span style="font-size:24px;font-weight:700;letter-spacing:-0.01em">Unfinished print found</span>
      <span class="opt" style="font-size:14px;color:var(--muted);line-height:1.45;max-width:300px">Power was lost during a print. The printer saved where it stopped and can pick up from that layer.</span>
    </div>

    <div style="background:var(--surface);border-radius:22px;padding:16px;display:flex;flex-direction:column;gap:12px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
        <span class="ellipsis" style="font-size:16px;font-weight:600">${esc(r.file.name)}</span>
        <span class="mono" style="font-size:15px;color:var(--orange)">${pct}%</span>
      </div>
      ${progressBar(pct, "var(--orange)")}
      <div class="grid-3">
        ${stat("X", r.x.toFixed(2), { onBg: true })}
        ${stat("Y", r.y.toFixed(2), { onBg: true })}
        ${stat("Z", r.z.toFixed(2), { onBg: true })}
        ${stat("Nozzle", `${r.nozzle}°`, { onBg: true, color: "var(--orange)" })}
        ${stat("Bed", `${r.bed}°`, { onBg: true, color: "var(--blue)" })}
        ${stat("Fan", `${r.fan}%`, { onBg: true })}
        ${stat("Speed", `${r.speed}%`, { onBg: true })}
        ${stat("Flow", `${r.flow}%`, { onBg: true })}
        ${stat("Elapsed", hms(r.elapsed).slice(0, 5), { onBg: true })}
      </div>
    </div>
  </div>

  <button class="btn btn-orange" data-action="resume"${printer.job ? " disabled" : ""}>${icon("play", 20)}Resume print</button>
  <div class="row-2">
    <a href="${link("main")}" class="btn btn-sm btn-secondary">Not now</a>
    <button class="btn btn-sm btn-danger" data-action="discard">Discard</button>
  </div>
</div>`;
    }
}
