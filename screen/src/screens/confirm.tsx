import { backOf, confirm, go, ScreenProps, toast } from "../core/app";
import { duration, fileSize } from "../core/html";
import { Icon } from "../core/icons";
import { FileEntry, printer } from "../core/printer";
import { Empty, Header, ModelPreview, Stat, Toggle } from "../core/ui";

/** Ask, then delete a file from the card. */
export async function deleteFile(f: FileEntry, after: string) {
    const ok = await confirm({
        title: "Delete this file?",
        body: `${f.name} will be removed from the card. This cannot be undone.`,
        confirmLabel: "Delete",
        danger: true,
    });
    if (!ok) return;
    printer.deleteFile(f);
    toast(`Deleted ${f.name}`);
    go(after);
}

export function ConfirmScreen({ params }: ScreenProps) {
    const f = printer.selectedFile;
    const back = backOf(params, "files");
    if (!f) {
        return (
            <div class="screen">
                <Header title="Start print?" back={back} />
                <Empty title="No file selected" />
            </div>
        );
    }
    const o = printer.options;
    const busy = printer.job !== null;
    return (
        <div class="screen">
            <Header title="Start print?" back={back}>
                <button class="icon-btn" aria-label="Delete file" style="background:var(--red-tint);color:var(--red)" onClick={() => deleteFile(f, "files")}>
                    <Icon name="trash" size={20} />
                </button>
            </Header>

            <div class="fill" style="border-radius:24px;background:var(--surface);display:flex;align-items:center;justify-content:center;position:relative">
                <ModelPreview label={"Thumbnail of " + f.name} />
                <span style="position:absolute;left:14px;top:14px;font-size:11px;font-weight:600;color:var(--muted);background:var(--bg);border-radius:8px;padding:4px 8px">
                    Slicer preview
                </span>
            </div>

            <div class="col" style="gap:12px">
                <span class="ellipsis" style="font-size:20px;font-weight:700">
                    {f.name}
                </span>
                <div class="grid-3">
                    <Stat k="Est. time" v={duration(f.duration ?? 0)} />
                    <Stat k="Filament" v={`${f.filament ?? 0} m`} />
                    <Stat k="Size" v={fileSize(f.size ?? 0)} />
                </div>
            </div>

            <div class="list" style="padding:4px 16px">
                <div class="list-row" style="height:56px">
                    <Icon name="bell" size={20} style="color:var(--muted)" />
                    <span style="flex:1">Sound when finished</span>
                    <Toggle on={o.finishSound} label="Sound when finished" onClick={() => printer.setOption("finishSound", !o.finishSound)} />
                </div>
                <div class="list-row" style="height:56px">
                    <Icon name="power" size={20} style="color:var(--muted)" />
                    <span style="flex:1">Power off after cool-down</span>
                    <Toggle on={o.autoOff} label="Power off after cool-down" onClick={() => printer.setOption("autoOff", !o.autoOff)} />
                </div>
            </div>

            <div style="display:flex;gap:8px">
                <button class="btn btn-outline" style="width:120px" onClick={() => toast("Scheduled printing is not designed yet")}>
                    <Icon name="clock" size={18} />
                    Schedule
                </button>
                <button
                    class="btn btn-red"
                    style="flex:1"
                    disabled={busy}
                    onClick={() => {
                        printer.startPrint(f);
                        go("printing");
                    }}
                >
                    <Icon name="play" size={20} />
                    {busy ? "Printer busy" : "Start print"}
                </button>
            </div>
        </div>
    );
}
