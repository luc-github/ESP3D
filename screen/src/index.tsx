import { render } from "preact";
import "./style.css";
import { App, currentRoute, go, ScreenComponent } from "./core/app";
import { printer } from "./core/printer";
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
const routes: Record<string, ScreenComponent> = {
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

// When a print ends while its screens are open, show the result.
let hadJob = printer.job !== null;
printer.subscribe(() => {
    const hasJob = printer.job !== null;
    if (hadJob && !hasJob && ["printing", "tuning"].includes(currentRoute().name)) go("finished");
    hadJob = hasJob;
});

// On power-up with a saved job -> Recovery (DESIGN.md §7).
if (!location.hash && printer.recovery) location.hash = "#/recovery";

render(<App routes={routes} home="main" />, document.getElementById("app")!);
