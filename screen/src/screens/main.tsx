import { link, toast } from "../core/app";
import { duration } from "../core/html";
import { Icon, IconName } from "../core/icons";
import { Heater, printer } from "../core/printer";
import { ProgressBar } from "../core/ui";

const TILES: Array<[route: string, label: string, sub: string, icon: IconName, accent: string]> = [
    ["preheat", "Preheat", "Nozzle & bed", "thermometer", "green"],
    ["motion", "Motion", "Jog & home axes", "move", "orange"],
    ["filament", "Filament", "Load / unload", "spool", "blue"],
    ["tools", "Tools", "Level, endstops, G-code", "wrench", "blue"],
    ["network", "Wi-Fi", "Remote control", "wifi", "green"],
    ["settings", "Settings", "Sound, language, save", "sliders", "orange"],
];

function TempCell({ label, h, color }: { label: string; h: Heater; color: string }) {
    return (
        <div class="col" style="gap:4px">
            <span class="cap">{label}</span>
            <span class="mono" style={`font-size:28px;color:${color}`}>
                {Math.round(h.current)}°
            </span>
            <span class="cap">{h.target > 0 ? `→ ${h.target}°` : "target off"}</span>
        </div>
    );
}

function PrintCard() {
    const job = printer.job;
    if (!job) {
        return (
            <a href={link("files")} style="display:flex;align-items:center;justify-content:space-between;height:80px;padding:0 20px;border-radius:22px;background:var(--red);color:var(--on-red)">
                <div class="col" style="gap:4px">
                    <span style="font-size:24px;font-weight:700;letter-spacing:-0.02em">Print</span>
                    <span style="font-size:14px;font-weight:500">Choose a file from SD or USB</span>
                </div>
                <span style="width:52px;height:52px;border-radius:16px;background:var(--on-red);color:var(--red);display:grid;place-items:center">
                    <Icon name="printer" size={26} />
                </span>
            </a>
        );
    }
    const paused = job.status === "paused";
    const color = paused ? "var(--orange)" : "var(--green)";
    return (
        <a
            href={link("printing")}
            style={`display:flex;flex-direction:column;justify-content:center;gap:10px;height:80px;padding:0 16px;border-radius:22px;background:var(--surface);border:1px solid ${paused ? "rgba(245,165,36,.4)" : "rgba(52,199,123,.35)"}`}
        >
            <div style="display:flex;align-items:center;gap:10px">
                <Icon name={paused ? "pause" : "printer"} size={20} style={`color:${color}`} />
                <span class="ellipsis" style="flex:1;font-size:15px;font-weight:600">
                    {job.file.name}
                </span>
                <span class="cap">{paused ? "Paused" : `~${duration(printer.remaining(job))} left`}</span>
                <span class="mono" style={`font-size:18px;color:${color}`}>
                    {Math.floor(job.progress * 100)}%
                </span>
            </div>
            <ProgressBar pct={job.progress * 100} color={color} />
        </a>
    );
}

function title(): string {
    const job = printer.job;
    if (job) return `${job.status === "paused" ? "Paused" : "Printing"} ${Math.floor(job.progress * 100)}%`;
    return printer.isHeating() ? "Heating" : "Ready to print";
}

export function MainScreen() {
    const h = printer.heaters;
    return (
        <div class="screen">
            <div class="hdr" style="justify-content:space-between">
                <div class="col" style="gap:2px">
                    <span style="font-size:13px;color:var(--muted);font-weight:500">
                        {printer.machine.model} · {printer.machine.firmware}
                    </span>
                    <h1 style="font-size:24px;font-weight:700;letter-spacing:-0.02em">{title()}</h1>
                </div>
                <a href={link("network")} class="icon-btn" aria-label="Wi-Fi" style={`color:${printer.wifi.connected ? "var(--green)" : "var(--muted)"}`}>
                    <Icon name="wifi" />
                </a>
            </div>

            <a href={link("preheat")} class="card temps3" style="padding:16px;gap:8px">
                <TempCell label="Nozzle 1" h={h.e0} color="var(--orange)" />
                <TempCell label="Nozzle 2" h={h.e1} color="var(--orange)" />
                <TempCell label="Bed" h={h.bed} color="var(--blue)" />
            </a>

            <PrintCard />

            <div class="fill" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));gap:12px">
                {TILES.map(([route, label, sub, icon, accent]) => (
                    <a key={route} href={link(route)} class={`tile bg-${accent}-tint`}>
                        <span class={`chip-icon fill-${accent}`} style="width:36px;height:36px;border-radius:11px">
                            <Icon name={icon} />
                        </span>
                        <span class="tile-text">
                            <span class="tile-label">{label}</span>
                            <span class="cap opt">{sub}</span>
                        </span>
                    </a>
                ))}
            </div>

            <div class="grid-3">
                <button class="quick-btn" onClick={() => printer.home()}>
                    <Icon name="home" size={18} />
                    Home all
                </button>
                <button
                    class="quick-btn"
                    onClick={() => {
                        printer.coolDown();
                        toast("Heaters off");
                    }}
                >
                    <Icon name="snowflake" size={18} />
                    Cool down
                </button>
                <button
                    class="quick-btn"
                    onClick={() => {
                        printer.motorsOff();
                        toast("Motors off");
                    }}
                >
                    <Icon name="power" size={18} />
                    Motors off
                </button>
            </div>
        </div>
    );
}
