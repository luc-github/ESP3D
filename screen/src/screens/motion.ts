import { Screen } from "../core/app";
import { icon, IconName } from "../core/icons";
import { Axis, printer } from "../core/printer";
import { header, segmented } from "../core/ui";

const STEPS = [0.1, 1, 10, 50];

const AXIS_COLOR: Record<Axis, string> = { x: "green", y: "orange", z: "blue" };

function jog(axis: Axis, dir: 1 | -1, chevron: IconName, extra = "") {
    const c = AXIS_COLOR[axis];
    return `<button class="jog" data-action="jog" data-arg="${axis}:${dir}" aria-label="Move ${axis.toUpperCase()} ${dir > 0 ? "plus" : "minus"}" style="background:var(--${c}-tint-2);color:var(--${c});${extra}">${icon(chevron)}${dir > 0 ? "+" : "−"}${axis.toUpperCase()}</button>`;
}

export class MotionScreen extends Screen<{ step: number }> {
    protected initialState() {
        return { step: 10 };
    }

    actions = {
        step: (el: HTMLElement) => this.setState({ step: Number(el.dataset.arg) }),
        jog: (el: HTMLElement) => {
            const [axis, dir] = el.dataset.arg!.split(":");
            printer.jog(axis as Axis, Number(dir) * this.state.step);
        },
        homeXY: () => printer.home("XY"),
        homeZ: () => printer.home("Z"),
        homeAll: () => printer.home(),
        motorsOff: () => {
            printer.motorsOff();
            this.app.toast("Motors off");
        },
    };

    render() {
        const p = printer.pos;
        const posCell = (axis: Axis, first = false) =>
            `<div class="col" style="gap:2px${first ? "" : ";border-left:1px solid var(--line);padding-left:14px"}"><span style="font-size:12px;color:var(--${AXIS_COLOR[axis]});font-weight:600">${axis.toUpperCase()}</span><span class="mono" style="font-size:24px">${p[axis].toFixed(2)}</span></div>`;

        return `
<div class="screen">
  ${header("Motion", "main")}

  <div class="card" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0">
    ${posCell("x", true)}${posCell("y")}${posCell("z")}
  </div>

  <div style="display:flex;align-items:center;gap:10px">
    <span style="font-size:13px;color:var(--muted);width:36px">Step</span>
    ${segmented(
        STEPS.map((s) => ({ label: `${s} mm`, value: String(s) })),
        String(this.state.step),
        "step",
        "",
        "flex:1;border-radius:14px;--seg-h:40px"
    )}
  </div>

  <div class="fill" style="display:flex;gap:12px">
    <div style="flex:1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));gap:8px;background:var(--surface);border-radius:24px;padding:10px">
      <span></span>${jog("y", 1, "chevronUp")}<span></span>
      ${jog("x", -1, "back")}
      <button class="jog" data-action="homeXY" aria-label="Home X and Y" style="background:var(--text);color:var(--bg)">${icon("home")}<span style="font-size:12px">XY</span></button>
      ${jog("x", 1, "chevronRight")}
      <span></span>${jog("y", -1, "chevronDown")}<span></span>
    </div>
    <div style="width:84px;display:flex;flex-direction:column;gap:8px">
      ${jog("z", 1, "chevronUp", "flex:1")}
      <button class="jog" data-action="homeZ" aria-label="Home Z" style="height:64px;background:var(--surface-3);color:var(--text)">${icon("home", 20)}<span style="font-size:12px">Z</span></button>
      ${jog("z", -1, "chevronDown", "flex:1")}
    </div>
  </div>

  <div style="display:flex;gap:8px">
    <button class="btn btn-red" style="flex:1" data-action="homeAll">${icon("home", 20)}Home all</button>
    <button class="btn btn-secondary" style="width:128px;font-size:14px" data-action="motorsOff">${icon("power", 18)}Motors off</button>
  </div>
</div>`;
    }
}
