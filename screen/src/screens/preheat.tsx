import { useState } from "preact/hooks";
import { link } from "../core/app";
import { Icon } from "../core/icons";
import { HeaterId, LIMITS, PRESETS, printer } from "../core/printer";
import { Header, Seg, Toggle } from "../core/ui";

type Ext = "e0" | "e1";

const CHART_W = 320;
const CHART_H = 150;
const CHART_MAX = 272; // degrees at the top of the chart

const y = (t: number) => (CHART_H - (t * CHART_H) / CHART_MAX).toFixed(1);

function line(values: number[]): string {
    const n = values.length;
    return values.map((v, i) => `${i ? "L" : "M"}${((i / (n - 1)) * CHART_W).toFixed(1)} ${y(v)}`).join("");
}

function step(id: HeaterId, d: number) {
    const h = printer.heaters[id];
    if (h.target > 0) printer.setTarget(id, h.target + d);
    else printer.setMemory(id, printer.heatMemory[id] + d);
}

function HeaterControls({ id, color }: { id: HeaterId; color: string }) {
    const h = printer.heaters[id];
    const on = h.target > 0;
    const shown = on ? h.target : printer.heatMemory[id];
    const name = id === "bed" ? "bed" : "nozzle";
    return (
        <div style="display:flex;align-items:center;gap:10px">
            <div class="col" style="flex:1">
                <span class="cap">Now</span>
                <span class="mono" style={`font-size:26px;color:${color}`}>
                    {Math.round(h.current)}°
                </span>
            </div>
            <button class="step-btn" aria-label={`Lower ${name} target`} disabled={shown <= LIMITS[id].min} onClick={() => step(id, -5)}>
                <Icon name="minus" size={20} />
            </button>
            <a
                href={link("keypad", { h: id, back: "preheat" })}
                style={`width:92px;height:48px;border-radius:14px;border:1.5px solid ${color};display:flex;flex-direction:column;align-items:center;justify-content:center`}
            >
                <span style="font-size:10px;color:var(--muted);line-height:1">TARGET</span>
                <span class="mono" style={`font-size:20px;line-height:1.2;${on ? "" : "opacity:.45"}`}>
                    {shown}°
                </span>
            </a>
            <button class="step-btn" aria-label={`Raise ${name} target`} disabled={shown >= LIMITS[id].max} onClick={() => step(id, 5)}>
                <Icon name="plus" size={20} />
            </button>
        </div>
    );
}

const DASH = { "stroke-width": 1.5, "stroke-dasharray": "4 5", opacity: 0.6, "vector-effect": "non-scaling-stroke" };
const LINE = { "stroke-width": 2.5, "vector-effect": "non-scaling-stroke" };

export function PreheatScreen() {
    const [e, setE] = useState<Ext>("e0");
    const noz = printer.heaters[e];
    const bed = printer.heaters.bed;
    const active = PRESETS.find((p) => noz.target === p.nozzle && bed.target === p.bed);
    const anyOn = noz.target > 0 || bed.target > 0;

    return (
        <div class="screen">
            <Header title="Preheat" back="main">
                <button class="text-btn" style="color:var(--blue)" onClick={() => printer.coolDown()}>
                    <Icon name="snowflake" size={18} />
                    Cool down
                </button>
            </Header>

            <div class="grid-3">
                {PRESETS.map((p) => (
                    <button
                        key={p.name}
                        onClick={() => {
                            printer.setTarget(e, p.nozzle);
                            printer.setTarget("bed", p.bed);
                        }}
                        style={`height:56px;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;${
                            active === p ? "background:var(--orange);color:var(--on-orange)" : "background:var(--surface);border:1px solid var(--line)"
                        }`}
                    >
                        <span style="font-size:15px;font-weight:700">{p.name}</span>
                        <span style="font-size:12px;font-family:var(--font-mono);opacity:.8">
                            {p.nozzle}° / {p.bed}°
                        </span>
                    </button>
                ))}
            </div>

            <div class="fill card" style="gap:8px">
                <div style="display:flex;justify-content:space-between;align-items:center">
                    <span style="font-size:13px;color:var(--muted);font-weight:500">Last 5 minutes</span>
                    <span class="cap" style="display:flex;gap:12px">
                        <span class="legend">
                            <span style="background:var(--orange)" />
                            Nozzle {e === "e0" ? 1 : 2}
                        </span>
                        <span class="legend">
                            <span style="background:var(--blue)" />
                            Bed
                        </span>
                    </span>
                </div>
                <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} preserveAspectRatio="none" style="flex:1;min-height:0;width:100%" role="img" aria-label="Temperature history of the last 5 minutes">
                    <path d="M0 37.5H320M0 75H320M0 112.5H320" stroke="#232831" stroke-width="1" vector-effect="non-scaling-stroke" />
                    {noz.target > 0 && <path d={`M0 ${y(noz.target)}H320`} stroke="#F5A524" {...DASH} />}
                    {bed.target > 0 && <path d={`M0 ${y(bed.target)}H320`} stroke="#5B9BFF" {...DASH} />}
                    <path d={line(printer.history[e])} stroke="#F5A524" {...LINE} />
                    <path d={line(printer.history.bed)} stroke="#5B9BFF" {...LINE} />
                </svg>
            </div>

            <div class="card">
                <div style="display:flex;align-items:center;gap:10px">
                    <span style="font-size:16px;font-weight:600">Nozzle</span>
                    <Seg
                        items={[
                            { value: "e0", label: "E1" },
                            { value: "e1", label: "E2" },
                        ]}
                        value={e}
                        onPick={setE}
                        class="on-bg"
                        style="padding:3px;border-radius:10px"
                    />
                    <span class="spacer" />
                    <Toggle on={noz.target > 0} label="Nozzle heater" onClick={() => printer.setHeaterOn(e, noz.target === 0)} />
                </div>
                <HeaterControls id={e} color="var(--orange)" />
            </div>

            <div class="card">
                <div style="display:flex;align-items:center;gap:10px">
                    <span style="font-size:16px;font-weight:600;flex:1">Bed</span>
                    <Toggle on={bed.target > 0} label="Bed heater" onClick={() => printer.setHeaterOn("bed", bed.target === 0)} />
                </div>
                <HeaterControls id="bed" color="var(--blue)" />
            </div>

            <button
                class="btn btn-orange"
                onClick={() => {
                    printer.setHeaterOn(e, true);
                    printer.setHeaterOn("bed", true);
                }}
            >
                <Icon name="thermometer" size={20} />
                {anyOn ? `Heating to ${noz.target}° / ${bed.target}°` : "Start heating"}
            </button>
        </div>
    );
}
