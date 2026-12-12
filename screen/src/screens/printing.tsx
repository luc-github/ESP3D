import { confirm, link } from "../core/app";
import { duration, hms } from "../core/html";
import { Icon, IconName } from "../core/icons";
import { Heater, printer } from "../core/printer";
import { Empty, Header } from "../core/ui";

const RING = 2 * Math.PI * 86;

function TempCell({ label, h, color }: { label: string; h: Heater; color: string }) {
    const on = h.target > 0;
    return (
        <div class="cell">
            <span class="micro">{label}</span>
            <span class="mono" style={`font-size:20px;color:${on ? color : "var(--muted)"}`}>
                {Math.round(h.current)}°
            </span>
            <span class="micro">{on ? `of ${h.target}°` : "off"}</span>
        </div>
    );
}

function RateCell({ label, value, icon }: { label: string; value: number; icon: IconName }) {
    return (
        <div class="cell" style="flex-direction:row;align-items:center;gap:8px">
            <Icon name={icon} size={20} style="color:var(--muted)" />
            <span class="col">
                <span class="micro">{label}</span>
                <span class="mono" style="font-size:16px">
                    {value}%
                </span>
            </span>
        </div>
    );
}

function Figure({ k, v, style = "" }: { k: string; v: string; style?: string }) {
    return (
        <div style={`display:flex;flex-direction:column;align-items:center;gap:2px;${style}`}>
            <span class="micro">{k}</span>
            <span class="mono" style={`font-size:16px`}>
                {v}
            </span>
        </div>
    );
}

async function stop() {
    const ok = await confirm({
        title: "Stop this print?",
        body: "The print cannot be resumed after it is stopped.",
        confirmLabel: "Stop print",
        danger: true,
    });
    if (ok) printer.stop();
}

export function PrintingScreen() {
    const job = printer.job;
    if (!job) {
        return (
            <div class="screen">
                <Header title="Printing" back="main" />
                <Empty icon="printer" title="No print running">
                    Choose a file to start one
                </Empty>
                <a href={link("files")} class="btn btn-red">
                    <Icon name="printer" size={20} />
                    Choose a file
                </a>
            </div>
        );
    }
    const paused = job.status === "paused";
    const accent = paused ? "var(--orange)" : "var(--green)";
    const h = printer.heaters;
    const r = printer.rates;
    const o = printer.options;

    return (
        <div class="screen">
            <div class="hdr">
                <div class="col" style="flex:1;gap:2px">
                    <span style={`font-size:13px;font-weight:600;color:${accent}`}>{paused ? "Paused" : "Printing"}</span>
                    <h1 class="ellipsis">{job.file.name}</h1>
                </div>
                <span class={`pill${o.autosave ? " on" : ""}`}>
                    <Icon name="save" size={14} />
                    Autosave
                </span>
                <span class={`pill${o.autoOff ? " on" : ""}`}>
                    <Icon name="power" size={14} />
                    Auto-off
                </span>
            </div>

            <div class="fill" style="background:var(--surface);border-radius:24px;padding:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px">
                <div class="ring">
                    <svg viewBox="0 0 200 200" aria-hidden="true">
                        <circle cx="100" cy="100" r="86" stroke="var(--surface-3)" stroke-width="14" />
                        <circle
                            cx="100"
                            cy="100"
                            r="86"
                            stroke={accent}
                            stroke-width="14"
                            opacity={job.progress < 0.005 ? 0 : 1}
                            stroke-dasharray={`${(job.progress * RING).toFixed(1)} ${RING.toFixed(1)}`}
                            transform="rotate(-90 100 100)"
                        />
                    </svg>
                    <div class="ring-label">
                        <span class="mono" style="font-size:52px;line-height:1">
                            {Math.floor(job.progress * 100)}
                            <span style="font-size:24px;color:var(--muted)">%</span>
                        </span>
                        <span style="font-size:13px;color:var(--muted)">
                            Layer {printer.layerOf(job)} of {job.file.layers ?? 1}
                        </span>
                    </div>
                </div>
                <div class="grid-3" style="align-self:stretch">
                    <Figure k="Elapsed" v={hms(job.elapsed)} />
                    <Figure k="Remaining" v={`~${duration(printer.remaining(job))}`} style="border-left:1px solid var(--line);border-right:1px solid var(--line);color:var(--green)" />
                    <Figure k="Z height" v={printer.pos.z.toFixed(2)} />
                </div>
            </div>

            <a href={link("tuning")} class="grid-3">
                <TempCell label="Nozzle 1" h={h.e0} color="var(--orange)" />
                <TempCell label="Nozzle 2" h={h.e1} color="var(--orange)" />
                <TempCell label="Bed" h={h.bed} color="var(--blue)" />
            </a>

            <a href={link("tuning")} class="grid-3">
                <RateCell label="Speed" value={r.speed} icon="gauge" />
                <RateCell label="Flow" value={r.flow} icon="droplet" />
                <RateCell label="Fan" value={r.fan} icon="fan" />
            </a>

            <div style="display:flex;gap:8px">
                <button aria-label="Stop print" class="ctl" style="background:var(--red-tint);color:var(--red)" onClick={stop}>
                    <Icon name="stop" size={24} />
                </button>
                <button
                    class="ctl"
                    style={`flex:1;background:${paused ? "var(--green)" : "var(--text)"};color:var(--bg);font-size:18px;font-weight:700;gap:10px;display:flex`}
                    onClick={() => (paused ? printer.resume() : printer.pause())}
                >
                    <Icon name={paused ? "play" : "pause"} />
                    {paused ? "Resume" : "Pause"}
                </button>
                <a href={link("tuning")} aria-label="Tune" class="ctl" style="background:var(--surface-2)">
                    <Icon name="sliders" />
                </a>
            </div>
        </div>
    );
}
