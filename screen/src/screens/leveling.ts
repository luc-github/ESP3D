import { Screen } from "../core/app";
import { icon } from "../core/icons";
import { printer } from "../core/printer";
import { header } from "../core/ui";

/** Bed points: position in % of the bed square, name, and bed-relative inset. */
const POINTS: Array<{ x: number; y: number; name: string }> = [
    { x: 14, y: 14, name: "back-left corner" },
    { x: 86, y: 14, name: "back-right corner" },
    { x: 86, y: 86, name: "front-right corner" },
    { x: 14, y: 86, name: "front-left corner" },
    { x: 50, y: 50, name: "centre" },
];

interface State {
    i: number;
    done: number[];
    homed: boolean;
}

export class LevelingScreen extends Screen<State> {
    protected initialState(): State {
        return { i: 0, done: [], homed: false };
    }

    mount() {
        this.moveTo(0);
    }

    /** G28 once, then for each point: G1 Z5 -> G1 X Y -> G1 Z0. */
    private moveTo(i: number) {
        if (!this.state.homed) {
            printer.home();
            this.state.homed = true;
        }
        const b = printer.machine.buildSize;
        const p = POINTS[i];
        printer.send("G1 Z5 F600");
        printer.send(`G1 X${Math.round((p.x / 100) * b.x)} Y${Math.round(((100 - p.y) / 100) * b.y)} F3000`);
        printer.send("G1 Z0 F600");
    }

    private go(i: number) {
        const done = Array.from(new Set([...this.state.done, this.state.i]));
        this.setState({ i, done });
        this.moveTo(i);
    }

    actions = {
        pick: (el: HTMLElement) => this.go(Number(el.dataset.arg)),
        prev: () => this.go(Math.max(0, this.state.i - 1)),
        next: () => {
            if (this.state.i === POINTS.length - 1) {
                printer.send("G1 Z5 F600");
                this.app.toast("Leveling done");
                this.app.go(this.back("tools"));
                return;
            }
            this.go(this.state.i + 1);
        },
        settings: () => this.app.toast("Leveling settings are not designed yet"),
    };

    render() {
        const s = this.state;
        const last = s.i === POINTS.length - 1;
        const dots = POINTS.map((_, j) => {
            const cur = j === s.i;
            const bg = cur ? "var(--orange)" : s.done.includes(j) ? "var(--green)" : "var(--line-strong)";
            return `<span style="height:6px;border-radius:3px;width:${cur ? 28 : 12}px;background:${bg};transition:width .2s"></span>`;
        }).join("");
        const points = POINTS.map((p, j) => {
            const cur = j === s.i;
            const ok = s.done.includes(j) && !cur;
            const size = cur ? 64 : 48;
            const look = cur
                ? "background:var(--orange);color:var(--on-orange);box-shadow:0 0 0 8px rgba(245,165,36,.18)"
                : ok
                  ? "background:var(--green-tint-2);color:var(--green);border:1.5px solid var(--green)"
                  : "background:var(--bg);color:var(--muted);border:1.5px solid var(--disabled)";
            return `<button data-action="pick" data-arg="${j}" aria-label="Point ${j + 1}, ${p.name}" style="position:absolute;left:${p.x}%;top:${p.y}%;transform:translate(-50%,-50%);width:${size}px;height:${size}px;border-radius:50%;font-size:${cur ? 22 : 16}px;font-weight:700;display:grid;place-items:center;${look}">${ok ? "✓" : j + 1}</button>`;
        }).join("");

        return `
<div class="screen">
  ${header("Leveling guide", this.back("tools"), `<button class="icon-btn" data-action="settings" aria-label="Leveling settings">${icon("sliders", 20)}</button>`)}

  <div style="display:flex;align-items:center;gap:6px">
    ${dots}
    <span style="margin-left:auto;font-size:14px;color:var(--muted)">Point <span style="color:var(--text);font-weight:600">${s.i + 1}</span> of ${POINTS.length}</span>
  </div>

  <div class="fill bed-wrap">
    <div class="bed">
      <div style="position:absolute;inset:18px;border:1.5px dashed #2C333E;border-radius:14px"></div>
      ${points}
      <span style="position:absolute;left:50%;bottom:-1px;transform:translateX(-50%);font-size:11px;color:var(--muted);background:var(--bg);padding:2px 10px;border-radius:8px 8px 0 0">Front</span>
    </div>
  </div>

  <div class="tip" style="font-size:14px">
    <span class="chip-icon" style="background:var(--orange-tint-2);color:var(--orange)">${icon("note", 18)}</span>
    <span>Slide a sheet of paper under the nozzle. Turn the knob under <strong>the ${POINTS[s.i].name}</strong> until the paper drags slightly.</span>
  </div>

  <div style="display:flex;gap:8px">
    <button class="btn btn-secondary" style="width:120px" data-action="prev"${s.i === 0 ? " disabled" : ""}>${icon("back", 18)}Previous</button>
    <button class="btn btn-orange" style="flex:1" data-action="next">${last ? "Finish" : "Next point"}${icon(last ? "check" : "arrowRight", 20)}</button>
  </div>
</div>`;
    }
}
