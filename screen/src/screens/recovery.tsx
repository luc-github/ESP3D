import { backOf, confirm, go, link, ScreenProps } from "../core/app";
import { hms } from "../core/html";
import { Icon } from "../core/icons";
import { printer } from "../core/printer";
import { Empty, Header, ProgressBar, Stat } from "../core/ui";

async function discard() {
    const ok = await confirm({
        title: "Discard the unfinished print?",
        body: "The saved position is deleted and the print cannot be resumed.",
        confirmLabel: "Discard",
        danger: true,
    });
    if (!ok) return;
    printer.discardRecovery();
    go("main");
}

export function RecoveryScreen({ params }: ScreenProps) {
    const r = printer.recovery;
    const back = backOf(params, "main");
    if (!r) {
        return (
            <div class="screen">
                <Header title="Recovery" back={back} />
                <Empty icon="history" title="No unfinished print">
                    After a power loss the last job shows up here so you can pick it up again.
                </Empty>
            </div>
        );
    }
    const pct = Math.floor(r.progress * 100);
    return (
        <div class="screen">
            <Header title="Recovery" back={back} />

            <div class="fill" style="display:flex;flex-direction:column;justify-content:center;gap:16px">
                <div style="display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center">
                    <span style="width:84px;height:84px;border-radius:42px;background:var(--orange-tint-2);color:var(--orange);display:grid;place-items:center">
                        <Icon name="zap" size={40} />
                    </span>
                    <span style="font-size:24px;font-weight:700;letter-spacing:-0.01em">Unfinished print found</span>
                    <span class="opt" style="font-size:14px;color:var(--muted);line-height:1.45;max-width:300px">
                        Power was lost during a print. The printer saved where it stopped and can pick up from that layer.
                    </span>
                </div>

                <div style="background:var(--surface);border-radius:22px;padding:16px;display:flex;flex-direction:column;gap:12px">
                    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
                        <span class="ellipsis" style="font-size:16px;font-weight:600">
                            {r.file.name}
                        </span>
                        <span class="mono" style="font-size:15px;color:var(--orange)">
                            {pct}%
                        </span>
                    </div>
                    <ProgressBar pct={pct} color="var(--orange)" />
                    <div class="grid-3">
                        <Stat k="X" v={r.x.toFixed(2)} onBg />
                        <Stat k="Y" v={r.y.toFixed(2)} onBg />
                        <Stat k="Z" v={r.z.toFixed(2)} onBg />
                        <Stat k="Nozzle" v={`${r.nozzle}°`} onBg color="var(--orange)" />
                        <Stat k="Bed" v={`${r.bed}°`} onBg color="var(--blue)" />
                        <Stat k="Fan" v={`${r.fan}%`} onBg />
                        <Stat k="Speed" v={`${r.speed}%`} onBg />
                        <Stat k="Flow" v={`${r.flow}%`} onBg />
                        <Stat k="Elapsed" v={hms(r.elapsed).slice(0, 5)} onBg />
                    </div>
                </div>
            </div>

            <button
                class="btn btn-orange"
                disabled={printer.job !== null}
                onClick={() => {
                    printer.resumeRecovery();
                    go("printing");
                }}
            >
                <Icon name="play" size={20} />
                Resume print
            </button>
            <div class="row-2">
                <a href={link("main")} class="btn btn-sm btn-secondary">
                    Not now
                </a>
                <button class="btn btn-sm btn-danger" onClick={discard}>
                    Discard
                </button>
            </div>
        </div>
    );
}
