import { currentRoute, go, ScreenComponent } from "./core/app";
import { Printer } from "./core/printer";
import { AboutScreen } from "./screens/about";
import { ConfirmScreen } from "./screens/confirm";
import { ConsoleScreen } from "./screens/console";
import { EndstopsScreen } from "./screens/endstops";
import { FilamentScreen } from "./screens/filament";
import { FilesScreen } from "./screens/files";
import { FinishedScreen } from "./screens/finished";
import { KeypadScreen } from "./screens/keypad";
import { LevelingScreen } from "./screens/leveling";
import { MainScreen } from "./screens/main";
import { MotionScreen } from "./screens/motion";
import { NetworkScreen } from "./screens/network";
import { PreheatScreen } from "./screens/preheat";
import { PrintingScreen } from "./screens/printing";
import { RecoveryScreen } from "./screens/recovery";
import { SettingsScreen } from "./screens/settings";
import { ToolsScreen } from "./screens/tools";
import { TuningScreen } from "./screens/tuning";

/* Navigation map: design/ts35-mobile/DESIGN.md §7 */
export const routes: Record<string, ScreenComponent> = {
    main: MainScreen,
    preheat: PreheatScreen,
    keypad: KeypadScreen,
    motion: MotionScreen,
    filament: FilamentScreen,
    network: NetworkScreen,
    files: FilesScreen,
    confirm: ConfirmScreen,
    printing: PrintingScreen,
    tuning: TuningScreen,
    finished: FinishedScreen,
    recovery: RecoveryScreen,
    tools: ToolsScreen,
    leveling: LevelingScreen,
    endstops: EndstopsScreen,
    console: ConsoleScreen,
    settings: SettingsScreen,
    about: AboutScreen,
};

export const HOME = "main";

/** When a print ends while its screens are open, show the result. */
export function watchJobEnd(printer: Printer): () => void {
    let hadJob = printer.job !== null;
    return printer.subscribe(() => {
        const hasJob = printer.job !== null;
        if (hadJob && !hasJob && ["printing", "tuning"].includes(currentRoute().name)) go("finished");
        hadJob = hasJob;
    });
}
