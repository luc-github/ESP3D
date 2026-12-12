import { Screen } from "../core/app";
import { esc, hms } from "../core/html";
import { icon } from "../core/icons";
import { printer } from "../core/printer";
import { header, stat, toggle } from "../core/ui";

export class FinishedScreen extends Screen<{ keepHeaters: boolean }> {
    protected initialState() {
        return { keepHeaters: false };
    }

    actions = {
        keep: () => this.setState({ keepHeaters: !this.state.keepHeaters }),
        delete: async () => {
            const f = printer.lastJob?.file;
            if (!f) return;
            const ok = await this.app.confirm({
                title: "Delete this file?",
                body: `${f.name} will be removed from the card. This cannot be undone.`,
                confirmLabel: "Delete",
                danger: true,
            });
            if (!ok) return;
            printer.deleteFile(f);
            this.app.toast(`Deleted ${f.name}`);
            this.app.go("main");
        },
        again: () => {
            const f = printer.lastJob?.file;
            if (!f) return;
            printer.startPrint(f);
            this.app.go("printing");
        },
        done: () => {
            if (!this.state.keepHeaters) printer.coolDown();
            this.app.go("main");
        },
    };

    render() {
        const job = printer.lastJob;
        if (!job) {
            return `
<div class="screen">
  ${header("Print finished", "main")}
  <div class="fill card" style="align-items:center;justify-content:center;color:var(--muted);font-size:14px">No finished print yet</div>
</div>`;
        }
        const stopped = job.status === "stopped";
        const color = stopped ? "orange" : "green";
        const layers = job.file.layers ?? 0;
        return `
<div class="screen">
  <div class="hdr" style="justify-content:flex-end">
    <button class="text-btn" data-action="delete" style="background:var(--red-tint);color:var(--red)">${icon("trash", 18)}Delete file</button>
  </div>

  <div class="fill" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center">
    <span style="width:112px;height:112px;border-radius:56px;background:var(--${color}-tint-2);color:var(--${color});display:grid;place-items:center">${stopped ? icon("stop", 52) : icon("check", 56, "stroke-width:2.5")}</span>
    <div class="col" style="gap:6px">
      <h1 style="font-size:30px;font-weight:700;letter-spacing:-0.02em">${stopped ? "Print stopped" : "Print finished"}</h1>
      <span style="font-size:16px;color:var(--muted)">${esc(job.file.name)}</span>
    </div>
  </div>

  <div class="grid-3">
    ${stat(stopped ? "Ran for" : "Total time", hms(job.elapsed))}
    ${stat("Filament", `${stopped ? ((job.file.filament ?? 0) * job.progress).toFixed(1) : job.file.filament ?? 0} m`)}
    ${stat("Layers", stopped ? `${Math.floor(job.progress * layers)}/${layers}` : String(layers))}
  </div>

  <div class="card" style="flex-direction:row;align-items:center;gap:12px;height:64px;padding:0 16px">
    ${icon("thermometer", 20, "color:var(--orange)")}
    <span class="col" style="flex:1"><span style="font-size:15px">Keep heaters on</span><span class="cap">Ready for the next print</span></span>
    ${toggle(this.state.keepHeaters, "keep", "Keep heaters on")}
  </div>

  <div class="row-2">
    <button class="btn btn-outline" style="font-size:16px" data-action="again">${icon("refresh", 18)}Print again</button>
    <button class="btn btn-green" style="font-size:16px" data-action="done">Done</button>
  </div>
</div>`;
    }
}
