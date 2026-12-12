import { link, Screen } from "../core/app";
import { esc } from "../core/html";
import { icon } from "../core/icons";
import { printer } from "../core/printer";
import { header, toggle } from "../core/ui";

type ToggleKey = "warnSound" | "finishSound" | "autosave" | "autoOff";

const TOGGLES: Array<[ToggleKey, string, string]> = [
    ["warnSound", "Warning sound", "Beep on errors and alerts"],
    ["finishSound", "Finish sound", "Beep when a print ends"],
    ["autosave", "Autosave", "Resume after power loss"],
    ["autoOff", "Auto power off", "Needs the power module"],
];

const chevron = icon("chevronRight", 16);

export class SettingsScreen extends Screen {
    actions = {
        flip: (el: HTMLElement) => {
            const key = el.dataset.arg as ToggleKey;
            if (key === "autosave") printer.setAutosave(!printer.options.autosave);
            else printer.setOption(key, !printer.options[key]);
        },
        todo: (el: HTMLElement) => this.app.toast(`${el.dataset.arg} is not designed yet`),
        revert: () => {
            printer.revertSettings();
            this.app.toast("Settings reverted from EEPROM");
        },
        save: () => {
            printer.saveSettings();
            this.app.toast("Saved to EEPROM");
        },
    };

    render() {
        const o = printer.options;
        const m = printer.machine;
        const b = m.buildSize;
        const navRow = (label: string, value: string, mono = false) =>
            `<button class="list-row" data-action="todo" data-arg="${esc(label)}"><span style="flex:1">${esc(label)}</span><span class="val"${mono ? ` style="font-family:var(--font-mono)"` : ""}>${esc(value)}${chevron}</span></button>`;

        return `
<div class="screen">
  ${header("Settings", this.back("main"))}

  <div class="fill" style="display:flex;flex-direction:column;gap:10px">
    <span class="group-title">Screen</span>
    <div class="list">
      ${TOGGLES.map(
          ([k, label, sub]) =>
              `<div class="list-row">
        <span class="col" style="flex:1;gap:1px"><span>${label}</span><span class="micro opt">${sub}</span></span>
        ${toggle(o[k], "flip", label, "sm", k)}
      </div>`
      ).join("")}
      ${navRow("Language", o.language)}
    </div>

    <span class="group-title" style="margin-top:4px">Machine</span>
    <div class="list">
      ${navRow("Build size", `${b.x}×${b.y}×${b.z}`, true)}
      ${navRow("Kinematics", m.kinematics)}
      <a href="${link("endstops", { back: "settings" })}" class="list-row"><span style="flex:1">Endstops</span><span class="val">X·Y·Z at MIN${chevron}</span></a>
      ${navRow("Touch calibration", "Run")}
    </div>
  </div>

  <div class="col" style="gap:8px">
    <span class="cap" style="text-align:center">Saving needs EEPROM_SETTINGS enabled in firmware</span>
    <div style="display:flex;gap:8px">
      <button class="btn btn-secondary" style="width:110px" data-action="revert">Revert</button>
      <button class="btn btn-green" style="flex:1;font-size:16px" data-action="save">${icon("saveFull", 20)}Save to EEPROM</button>
    </div>
  </div>
</div>`;
    }
}
