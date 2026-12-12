import { Screen } from "../core/app";
import { duration, esc, fileSize } from "../core/html";
import { icon } from "../core/icons";
import { FileEntry, printer } from "../core/printer";
import { header, modelPreview, stat, toggle } from "../core/ui";

export class ConfirmScreen extends Screen {
    private get file(): FileEntry | null {
        return printer.selectedFile;
    }

    actions = {
        delete: async () => {
            const f = this.file;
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
            this.app.go("files");
        },
        sound: () => printer.setOption("finishSound", !printer.options.finishSound),
        autoOff: () => printer.setOption("autoOff", !printer.options.autoOff),
        schedule: () => this.app.toast("Scheduled printing is not designed yet"),
        start: () => {
            const f = this.file;
            if (!f) return;
            printer.startPrint(f);
            this.app.go("printing");
        },
    };

    render() {
        const f = this.file;
        if (!f) {
            return `
<div class="screen">
  ${header("Start print?", "files")}
  <div class="fill card" style="align-items:center;justify-content:center;color:var(--muted);font-size:14px">No file selected</div>
</div>`;
        }
        const o = printer.options;
        const busy = printer.job !== null;
        return `
<div class="screen">
  ${header("Start print?", this.back("files"), `<button class="icon-btn" data-action="delete" aria-label="Delete file" style="background:var(--red-tint);color:var(--red)">${icon("trash", 20)}</button>`)}

  <div class="fill" style="border-radius:24px;background:var(--surface);display:flex;align-items:center;justify-content:center;position:relative">
    ${modelPreview("Thumbnail of " + f.name)}
    <span style="position:absolute;left:14px;top:14px;font-size:11px;font-weight:600;color:var(--muted);background:var(--bg);border-radius:8px;padding:4px 8px">Slicer preview</span>
  </div>

  <div class="col" style="gap:12px">
    <span class="ellipsis" style="font-size:20px;font-weight:700">${esc(f.name)}</span>
    <div class="grid-3">
      ${stat("Est. time", duration(f.duration ?? 0))}
      ${stat("Filament", `${f.filament ?? 0} m`)}
      ${stat("Size", fileSize(f.size ?? 0))}
    </div>
  </div>

  <div class="list" style="padding:4px 16px">
    <div class="list-row" style="height:56px">
      ${icon("bell", 20, "color:var(--muted)")}
      <span style="flex:1">Sound when finished</span>
      ${toggle(o.finishSound, "sound", "Sound when finished")}
    </div>
    <div class="list-row" style="height:56px">
      ${icon("power", 20, "color:var(--muted)")}
      <span style="flex:1">Power off after cool-down</span>
      ${toggle(o.autoOff, "autoOff", "Power off after cool-down")}
    </div>
  </div>

  <div style="display:flex;gap:8px">
    <button class="btn btn-outline" style="width:120px" data-action="schedule">${icon("clock", 18)}Schedule</button>
    <button class="btn btn-red" style="flex:1" data-action="start"${busy ? " disabled" : ""}>${icon("play", 20)}${busy ? "Printer busy" : "Start print"}</button>
  </div>
</div>`;
    }
}
