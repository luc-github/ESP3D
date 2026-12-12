import { useState } from "preact/hooks";
import { toast } from "../core/app";
import { Icon, IconName } from "../core/icons";
import { Axis, printer } from "../core/printer";
import { Header, Seg } from "../core/ui";

const STEPS = [0.1, 1, 10, 50];
const AXIS_COLOR: Record<Axis, string> = { x: "green", y: "orange", z: "blue" };

function Jog({ axis, dir, icon, step, style = "" }: { axis: Axis; dir: 1 | -1; icon: IconName; step: number; style?: string }) {
    const c = AXIS_COLOR[axis];
    const A = axis.toUpperCase();
    return (
        <button
            class="jog"
            aria-label={`Move ${A} ${dir > 0 ? "plus" : "minus"}`}
            style={`background:var(--${c}-tint-2);color:var(--${c});${style}`}
            onClick={() => printer.jog(axis, dir * step)}
        >
            <Icon name={icon} />
            {dir > 0 ? "+" : "−"}
            {A}
        </button>
    );
}

function Pos({ axis, first }: { axis: Axis; first?: boolean }) {
    return (
        <div class="col" style={first ? "gap:2px" : "gap:2px;border-left:1px solid var(--line);padding-left:14px"}>
            <span style={`font-size:12px;color:var(--${AXIS_COLOR[axis]});font-weight:600`}>{axis.toUpperCase()}</span>
            <span class="mono" style="font-size:24px">
                {printer.pos[axis].toFixed(2)}
            </span>
        </div>
    );
}

export function MotionScreen() {
    const [step, setStep] = useState(10);
    return (
        <div class="screen">
            <Header title="Motion" back="main" />

            <div class="card" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0">
                <Pos axis="x" first />
                <Pos axis="y" />
                <Pos axis="z" />
            </div>

            <div style="display:flex;align-items:center;gap:10px">
                <span style="font-size:13px;color:var(--muted);width:36px">Step</span>
                <Seg items={STEPS.map((s) => ({ value: s, label: `${s} mm` }))} value={step} onPick={setStep} style="flex:1;border-radius:14px;--seg-h:40px" />
            </div>

            <div class="fill" style="display:flex;gap:12px">
                <div style="flex:1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));gap:8px;background:var(--surface);border-radius:24px;padding:10px">
                    <span />
                    <Jog axis="y" dir={1} icon="chevronUp" step={step} />
                    <span />
                    <Jog axis="x" dir={-1} icon="back" step={step} />
                    <button class="jog" aria-label="Home X and Y" style="background:var(--text);color:var(--bg)" onClick={() => printer.home("XY")}>
                        <Icon name="home" />
                        <span style="font-size:12px">XY</span>
                    </button>
                    <Jog axis="x" dir={1} icon="chevronRight" step={step} />
                    <span />
                    <Jog axis="y" dir={-1} icon="chevronDown" step={step} />
                    <span />
                </div>
                <div style="width:84px;display:flex;flex-direction:column;gap:8px">
                    <Jog axis="z" dir={1} icon="chevronUp" step={step} style="flex:1" />
                    <button class="jog" aria-label="Home Z" style="height:64px;background:var(--surface-3);color:var(--text)" onClick={() => printer.home("Z")}>
                        <Icon name="home" size={20} />
                        <span style="font-size:12px">Z</span>
                    </button>
                    <Jog axis="z" dir={-1} icon="chevronDown" step={step} style="flex:1" />
                </div>
            </div>

            <div style="display:flex;gap:8px">
                <button class="btn btn-red" style="flex:1" onClick={() => printer.home()}>
                    <Icon name="home" size={20} />
                    Home all
                </button>
                <button
                    class="btn btn-secondary"
                    style="width:128px;font-size:14px"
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
