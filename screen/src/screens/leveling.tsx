import { useEffect, useRef, useState } from "preact/hooks";
import { backOf, go, ScreenProps, toast } from "../core/app";
import { Icon } from "../core/icons";
import { printer } from "../core/printer";
import { Header } from "../core/ui";

/** Bed points in % of the bed square (y = 0 is the back edge). */
const POINTS: Array<[x: number, y: number, name: string]> = [
    [14, 14, "back-left corner"],
    [86, 14, "back-right corner"],
    [86, 86, "front-right corner"],
    [14, 86, "front-left corner"],
    [50, 50, "centre"],
];

export function LevelingScreen({ params }: ScreenProps) {
    const back = backOf(params, "tools");
    const [i, setI] = useState(0);
    const [done, setDone] = useState<number[]>([]);
    const homed = useRef(false);

    /** G28 once, then for each point: G1 Z5 -> G1 X Y -> G1 Z0. */
    const moveTo = (n: number) => {
        if (!homed.current) {
            printer.home();
            homed.current = true;
        }
        const b = printer.machine.buildSize;
        const [x, y] = POINTS[n];
        printer.send("G1 Z5 F600");
        printer.send(`G1 X${Math.round((x / 100) * b.x)} Y${Math.round(((100 - y) / 100) * b.y)} F3000`);
        printer.send("G1 Z0 F600");
    };

    useEffect(() => moveTo(0), []);

    const goTo = (n: number) => {
        if (!done.includes(i)) setDone([...done, i]);
        setI(n);
        moveTo(n);
    };
    const last = i === POINTS.length - 1;

    return (
        <div class="screen">
            <Header title="Leveling guide" back={back}>
                <button class="icon-btn" aria-label="Leveling settings" onClick={() => toast("Leveling settings are not designed yet")}>
                    <Icon name="sliders" size={20} />
                </button>
            </Header>

            <div style="display:flex;align-items:center;gap:6px">
                {POINTS.map((_, j) => (
                    <span
                        key={j}
                        style={`height:6px;border-radius:3px;transition:width .2s;width:${j === i ? 28 : 12}px;background:${
                            j === i ? "var(--orange)" : done.includes(j) ? "var(--green)" : "var(--line-strong)"
                        }`}
                    />
                ))}
                <span style="margin-left:auto;font-size:14px;color:var(--muted)">
                    Point <span style="color:var(--text);font-weight:600">{i + 1}</span> of {POINTS.length}
                </span>
            </div>

            <div class="fill bed-wrap">
                <div class="bed">
                    <div style="position:absolute;inset:18px;border:1.5px dashed #2C333E;border-radius:14px" />
                    {POINTS.map(([x, y, name], j) => {
                        const cur = j === i;
                        const ok = done.includes(j) && !cur;
                        const size = cur ? 64 : 48;
                        return (
                            <button
                                key={j}
                                aria-label={`Point ${j + 1}, ${name}`}
                                onClick={() => goTo(j)}
                                style={`position:absolute;left:${x}%;top:${y}%;transform:translate(-50%,-50%);width:${size}px;height:${size}px;border-radius:50%;font-size:${
                                    cur ? 22 : 16
                                }px;font-weight:700;display:grid;place-items:center;${
                                    cur
                                        ? "background:var(--orange);color:var(--on-orange);box-shadow:0 0 0 8px rgba(245,165,36,.18)"
                                        : ok
                                          ? "background:var(--green-tint-2);color:var(--green);border:1.5px solid var(--green)"
                                          : "background:var(--bg);color:var(--muted);border:1.5px solid var(--disabled)"
                                }`}
                            >
                                {ok ? "✓" : j + 1}
                            </button>
                        );
                    })}
                    <span style="position:absolute;left:50%;bottom:-1px;transform:translateX(-50%);font-size:11px;color:var(--muted);background:var(--bg);padding:2px 10px;border-radius:8px 8px 0 0">
                        Front
                    </span>
                </div>
            </div>

            <div class="tip" style="font-size:14px">
                <span class="chip-icon" style="background:var(--orange-tint-2);color:var(--orange)">
                    <Icon name="note" size={18} />
                </span>
                <span>
                    Slide a sheet of paper under the nozzle. Turn the knob under <strong>the {POINTS[i][2]}</strong> until the paper drags slightly.
                </span>
            </div>

            <div style="display:flex;gap:8px">
                <button class="btn btn-secondary" style="width:120px" disabled={i === 0} onClick={() => goTo(i - 1)}>
                    <Icon name="back" size={18} />
                    Previous
                </button>
                <button
                    class="btn btn-orange"
                    style="flex:1"
                    onClick={() => {
                        if (!last) return goTo(i + 1);
                        printer.send("G1 Z5 F600");
                        toast("Leveling done");
                        go(back);
                    }}
                >
                    {last ? "Finish" : "Next point"}
                    <Icon name={last ? "check" : "arrowRight"} size={20} />
                </button>
            </div>
        </div>
    );
}
