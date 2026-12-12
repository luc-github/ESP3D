import { useState } from "preact/hooks";
import { toast } from "../core/app";
import { Icon } from "../core/icons";
import { printer } from "../core/printer";
import { Header, ProgressBar, Seg } from "../core/ui";

type Ext = "e0" | "e1";

const LENGTHS = [1, 5, 10, 50];
/** mm/min for each speed (TS35 Low / Medium / High) */
const SPEEDS: Record<string, number> = { Slow: 60, Normal: 180, Fast: 600 };
const LOAD = 100;

export function FilamentScreen() {
    const [e, setE] = useState<Ext>("e0");
    const [len, setLen] = useState(10);
    const [speed, setSpeed] = useState("Normal");

    const h = printer.heaters[e];
    const minT = printer.machine.extrudeMinTemp;
    const ready = printer.canExtrude(e);
    const heating = h.target >= minT;
    const goal = h.target > 0 ? h.target : minT;
    const [noteColor, note] = ready
        ? ["var(--green)", "Hot enough to extrude"]
        : heating
          ? ["var(--orange)", `Heating — extrusion unlocks at ${minT}°`]
          : ["var(--muted)", `Nozzle is cold — heat it to at least ${minT}° to extrude`];

    return (
        <div class="screen">
            <Header title="Filament" back="main">
                <Seg
                    items={[
                        { value: "e0", label: "E1" },
                        { value: "e1", label: "E2" },
                    ]}
                    value={e}
                    onPick={setE}
                />
            </Header>

            <div class="card" style="gap:10px">
                <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px">
                    <span style="font-size:14px;font-weight:600">Nozzle {e === "e0" ? 1 : 2}</span>
                    <span class="mono" style="font-size:20px;color:var(--orange)">
                        {Math.round(h.current)}° <span style="color:var(--muted);font-size:14px">/ {h.target > 0 ? h.target + "°" : "off"}</span>
                    </span>
                </div>
                <ProgressBar pct={Math.round((h.current / goal) * 100)} color="var(--orange)" />
                <div style="display:flex;align-items:center;gap:8px;min-height:18px">
                    <span style={`flex:1;font-size:12px;color:${noteColor}`}>{note}</span>
                    {!heating && (
                        <button
                            onClick={() => printer.setHeaterOn(e, true)}
                            style="height:30px;padding:0 10px;border-radius:10px;background:var(--orange-tint-2);color:var(--orange);font-size:12px;font-weight:600;display:flex;align-items:center;gap:4px"
                        >
                            <Icon name="thermometer" size={14} />
                            Heat to {printer.heatMemory[e]}°
                        </button>
                    )}
                </div>
            </div>

            <div class="fill grid-2" style="gap:12px">
                <button
                    class="big-btn fill-blue"
                    disabled={!ready}
                    onClick={() => {
                        printer.loadFilament(e);
                        toast(`Loading ${LOAD} mm`);
                    }}
                >
                    <span class="big-icon" style="background:var(--on-blue);color:var(--blue)">
                        <Icon name="load" size={26} />
                    </span>
                    <span class="col" style="gap:4px">
                        <span style="font-size:20px;font-weight:700">Load</span>
                        <span class="opt" style="font-size:13px;font-weight:500">
                            Feeds {LOAD} mm into the nozzle
                        </span>
                    </span>
                </button>
                <button
                    class="big-btn bg-surface"
                    disabled={!ready}
                    onClick={() => {
                        printer.unloadFilament(e);
                        toast(`Unloading ${LOAD} mm`);
                    }}
                >
                    <span class="big-icon" style="background:var(--blue-tint-2);color:var(--blue)">
                        <Icon name="unload" size={26} />
                    </span>
                    <span class="col" style="gap:4px">
                        <span style="font-size:20px;font-weight:700">Unload</span>
                        <span class="opt" style="font-size:13px;color:var(--muted);font-weight:500">
                            Retracts {LOAD} mm out of the hotend
                        </span>
                    </span>
                </button>
            </div>

            <div class="card" style="gap:10px">
                <span class="card-title">Manual extrude</span>
                <div style="display:flex;align-items:center;gap:10px">
                    <span class="cap" style="width:52px">
                        Length
                    </span>
                    <Seg items={LENGTHS.map((v) => ({ value: v, label: `${v} mm` }))} value={len} onPick={setLen} class="on-bg" style="flex:1" />
                </div>
                <div style="display:flex;align-items:center;gap:10px">
                    <span class="cap" style="width:52px">
                        Speed
                    </span>
                    <Seg items={Object.keys(SPEEDS).map((v) => ({ value: v, label: v }))} value={speed} onPick={setSpeed} class="on-bg" style="flex:1" />
                </div>
                <div class="grid-2" style="margin-top:2px">
                    <button class="btn btn-sm btn-outline" disabled={!ready} onClick={() => printer.extrude(e, -len, SPEEDS[speed])}>
                        <Icon name="arrowUp" size={18} />
                        Retract
                    </button>
                    <button class="btn btn-sm btn-orange" style="font-size:15px" disabled={!ready} onClick={() => printer.extrude(e, len, SPEEDS[speed])}>
                        <Icon name="arrowDown" size={18} />
                        Extrude
                    </button>
                </div>
                <span class="cap" style="text-align:center">
                    Extruded this session: <span style="font-family:var(--font-mono);color:var(--text)">{printer.extrudedSession} mm</span>
                </span>
            </div>
        </div>
    );
}
