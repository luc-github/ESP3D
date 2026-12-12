import { backOf, link, ScreenProps, toast } from "../core/app";
import { Icon } from "../core/icons";
import { printer } from "../core/printer";
import { Header, Toggle } from "../core/ui";

type ToggleKey = "warnSound" | "finishSound" | "autosave" | "autoOff";

const TOGGLES: Array<[ToggleKey, string, string]> = [
    ["warnSound", "Warning sound", "Beep on errors and alerts"],
    ["finishSound", "Finish sound", "Beep when a print ends"],
    ["autosave", "Autosave", "Resume after power loss"],
    ["autoOff", "Auto power off", "Needs the power module"],
];

function NavRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
    return (
        <button class="list-row" onClick={() => toast(`${label} is not designed yet`)}>
            <span style="flex:1">{label}</span>
            <span class="val" style={mono ? "font-family:var(--font-mono)" : undefined}>
                {value}
                <Icon name="chevronRight" size={16} />
            </span>
        </button>
    );
}

function flip(key: ToggleKey) {
    if (key === "autosave") printer.setAutosave(!printer.options.autosave);
    else printer.setOption(key, !printer.options[key]);
}

export function SettingsScreen({ params }: ScreenProps) {
    const o = printer.options;
    const m = printer.machine;
    const b = m.buildSize;
    return (
        <div class="screen">
            <Header title="Settings" back={backOf(params, "main")} />

            <div class="fill" style="display:flex;flex-direction:column;gap:10px">
                <span class="group-title">Screen</span>
                <div class="list">
                    {TOGGLES.map(([k, label, sub]) => (
                        <div key={k} class="list-row">
                            <span class="col" style="flex:1;gap:1px">
                                <span>{label}</span>
                                <span class="micro opt">{sub}</span>
                            </span>
                            <Toggle on={o[k]} label={label} size="sm" onClick={() => flip(k)} />
                        </div>
                    ))}
                    <NavRow label="Language" value={o.language} />
                </div>

                <span class="group-title" style="margin-top:4px">
                    Machine
                </span>
                <div class="list">
                    <NavRow label="Build size" value={`${b.x}×${b.y}×${b.z}`} mono />
                    <NavRow label="Kinematics" value={m.kinematics} />
                    <a href={link("endstops", { back: "settings" })} class="list-row">
                        <span style="flex:1">Endstops</span>
                        <span class="val">
                            X·Y·Z at MIN
                            <Icon name="chevronRight" size={16} />
                        </span>
                    </a>
                    <NavRow label="Touch calibration" value="Run" />
                </div>
            </div>

            <div class="col" style="gap:8px">
                <span class="cap" style="text-align:center">
                    Saving needs EEPROM_SETTINGS enabled in firmware
                </span>
                <div style="display:flex;gap:8px">
                    <button
                        class="btn btn-secondary"
                        style="width:110px"
                        onClick={() => {
                            printer.revertSettings();
                            toast("Settings reverted from EEPROM");
                        }}
                    >
                        Revert
                    </button>
                    <button
                        class="btn btn-green"
                        style="flex:1;font-size:16px"
                        onClick={() => {
                            printer.saveSettings();
                            toast("Saved to EEPROM");
                        }}
                    >
                        <Icon name="saveFull" size={20} />
                        Save to EEPROM
                    </button>
                </div>
            </div>
        </div>
    );
}
