import { useState } from "preact/hooks";
import { go } from "../core/app";
import { hms } from "../core/html";
import { Icon } from "../core/icons";
import { printer } from "../core/printer";
import { Empty, Header, Stat, Toggle } from "../core/ui";
import { deleteFile } from "./confirm";

export function FinishedScreen() {
    const [keep, setKeep] = useState(false);
    const job = printer.lastJob;
    if (!job) {
        return (
            <div class="screen">
                <Header title="Print finished" back="main" />
                <Empty title="No finished print yet" />
            </div>
        );
    }
    const f = job.file;
    const stopped = job.status === "stopped";
    const color = stopped ? "orange" : "green";
    const layers = f.layers ?? 0;
    const filament = f.filament ?? 0;

    return (
        <div class="screen">
            <div class="hdr" style="justify-content:flex-end">
                <button class="text-btn" style="background:var(--red-tint);color:var(--red)" onClick={() => deleteFile(f, "main")}>
                    <Icon name="trash" size={18} />
                    Delete file
                </button>
            </div>

            <div class="fill" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center">
                <span style={`width:112px;height:112px;border-radius:56px;background:var(--${color}-tint-2);color:var(--${color});display:grid;place-items:center`}>
                    {stopped ? <Icon name="stop" size={52} /> : <Icon name="check" size={56} style="stroke-width:2.5" />}
                </span>
                <div class="col" style="gap:6px">
                    <h1 style="font-size:30px;letter-spacing:-0.02em">{stopped ? "Print stopped" : "Print finished"}</h1>
                    <span style="font-size:16px;color:var(--muted)">{f.name}</span>
                </div>
            </div>

            <div class="grid-3">
                <Stat k={stopped ? "Ran for" : "Total time"} v={hms(job.elapsed)} />
                <Stat k="Filament" v={`${stopped ? (filament * job.progress).toFixed(1) : filament} m`} />
                <Stat k="Layers" v={stopped ? `${Math.floor(job.progress * layers)}/${layers}` : String(layers)} />
            </div>

            <div class="card" style="flex-direction:row;align-items:center;gap:12px;height:64px;padding:0 16px">
                <Icon name="thermometer" size={20} style="color:var(--orange)" />
                <span class="col" style="flex:1">
                    <span style="font-size:15px">Keep heaters on</span>
                    <span class="cap">Ready for the next print</span>
                </span>
                <Toggle on={keep} label="Keep heaters on" onClick={() => setKeep(!keep)} />
            </div>

            <div class="row-2">
                <button
                    class="btn btn-outline"
                    style="font-size:16px"
                    onClick={() => {
                        printer.startPrint(f);
                        go("printing");
                    }}
                >
                    <Icon name="refresh" size={18} />
                    Print again
                </button>
                <button
                    class="btn btn-green"
                    style="font-size:16px"
                    onClick={() => {
                        if (!keep) printer.coolDown();
                        go("main");
                    }}
                >
                    Done
                </button>
            </div>
        </div>
    );
}
