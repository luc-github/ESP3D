/*
 * Printer model used by every screen.
 *
 * The UI is not connected to ESP3D or a printer yet. Everything here is local
 * mock data with a small simulation (heaters, print progress, endstops), so
 * the screens behave realistically in a browser. Each action already emits the
 * Marlin G-code that DESIGN.md lists for it through `send()`: that is the seam
 * where the real transport (ESP3D HTTP / WebSocket) will plug in later.
 */
import { clamp, round } from "./html";

export type HeaterId = "e0" | "e1" | "bed";
export type Axis = "x" | "y" | "z";
export type JobStatus = "printing" | "paused" | "finished" | "stopped";
export type LogKind = "cmd" | "ok" | "warn";
export type StorageId = "sd" | "usb";

export interface Heater {
    current: number;
    target: number;
}

export interface FileEntry {
    name: string;
    type: "file" | "folder";
    /** bytes */
    size?: number;
    /** estimated print time, seconds */
    duration?: number;
    /** metres */
    filament?: number;
    layers?: number;
    isNew?: boolean;
    children?: FileEntry[];
}

export interface Job {
    file: FileEntry;
    status: JobStatus;
    /** 0..1 */
    progress: number;
    /** seconds */
    elapsed: number;
    /** targets when the job started, used by Tuning > Reset */
    startTargets: { e0: number; bed: number };
}

export interface RecoveryInfo {
    file: FileEntry;
    progress: number;
    x: number;
    y: number;
    z: number;
    nozzle: number;
    bed: number;
    fan: number;
    speed: number;
    flow: number;
    elapsed: number;
}

export interface LogLine {
    text: string;
    kind: LogKind;
}

export interface Network {
    name: string;
    quality: "Strong" | "Good" | "Weak";
    locked: boolean;
}

export interface Preset {
    name: string;
    nozzle: number;
    bed: number;
}

export const LIMITS = {
    e0: { min: 0, max: 300 },
    e1: { min: 0, max: 300 },
    bed: { min: 0, max: 120 },
} as const;

export const PRESETS: readonly Preset[] = [
    { name: "PLA", nozzle: 200, bed: 60 },
    { name: "PETG", nozzle: 235, bed: 80 },
    { name: "ABS", nozzle: 240, bed: 100 },
];

/** Samples kept for the Preheat chart: 5 minutes at 1 per second. */
export const HISTORY_LENGTH = 300;
const LOG_LENGTH = 18;
const AMBIENT = 24;

function gfile(
    name: string,
    sizeKb: number,
    minutes: number,
    extra: Partial<FileEntry> = {}
): FileEntry {
    return {
        name,
        type: "file",
        size: sizeKb * 1024,
        duration: minutes * 60,
        filament: round(minutes * 0.085, 1),
        layers: Math.max(10, Math.round(minutes * 1.25)),
        ...extra,
    };
}

function folder(name: string, count: number, prefix: string): FileEntry {
    const children: FileEntry[] = [];
    for (let i = 1; i <= count; i++) {
        children.push(
            gfile(
                `${prefix}_${String(i).padStart(2, "0")}.gcode`,
                300 + ((i * 137) % 900),
                12 + ((i * 29) % 90)
            )
        );
    }
    return { name, type: "folder", children };
}

const MODEL_GCODE = gfile("model.gcode", 890, 38, { filament: 3.2, layers: 48 });

function mockSd(): FileEntry[] {
    return [
        folder("Marble Machine", 14, "marble_part"),
        folder("Iron Man MK6 Suit", 38, "mk6_piece"),
        gfile("Soldering Fingers.gcode", 2458, 112, { isNew: true }),
        gfile("OTTO_head_v3.gcode", 5222, 250),
        MODEL_GCODE,
        gfile("calibration_cube.gcode", 210, 14),
        gfile("benchy.gcode", 1530, 96, { isNew: true }),
        gfile("phone_stand.gcode", 1210, 71),
        gfile("cable_clip_x10.gcode", 340, 22),
        gfile("gear_set.gcode", 2870, 143),
        gfile("vase_spiral.gcode", 760, 64),
        gfile("lithophane.gcode", 3980, 185),
        gfile("tool_holder.gcode", 1890, 118),
        gfile("spool_holder.gcode", 2240, 131),
        gfile("hinge_test.gcode", 180, 11),
        gfile("temp_tower.gcode", 650, 47),
    ];
}

function mockUsb(): FileEntry[] {
    return [
        gfile("drawer_handle.gcode", 420, 29),
        gfile("plant_pot.gcode", 2310, 166, { isNew: true }),
        gfile("raspberry_case.gcode", 1720, 102),
    ];
}

function flatHistory(v: number): number[] {
    return new Array<number>(HISTORY_LENGTH).fill(v);
}

export class Printer {
    readonly machine = {
        model: "JZ-TS35",
        description: "JZ 3DP Touch Screen",
        firmware: "Marlin",
        screenVersion: "V3.0.0",
        serial: "123456",
        maker: "ShenZhen JiZhi Technology",
        updates: "github.com/miblooming",
        /** EXTRUDE_MINTEMP of the firmware */
        extrudeMinTemp: 180,
        buildSize: { x: 220, y: 220, z: 250 },
        kinematics: "Cartesian",
    };

    heaters: Record<HeaterId, Heater> = {
        e0: { current: 26, target: 0 },
        e1: { current: 25, target: 0 },
        bed: { current: 24, target: 0 },
    };
    /** Target a heater gets when it is switched on again (Preheat). */
    heatMemory: Record<HeaterId, number> = { e0: 200, e1: 200, bed: 60 };
    history: Record<HeaterId, number[]> = {
        e0: flatHistory(26),
        e1: flatHistory(25),
        bed: flatHistory(24),
    };

    pos = { x: 0, y: 120.5, z: 10 };
    rates = { speed: 100, flow: 100, fan: 100 };
    zOffset = 0;
    extrudedSession = 0;

    options = {
        warnSound: true,
        finishSound: true,
        autosave: true,
        autoOff: false,
        language: "English",
    };

    job: Job | null = null;
    /** The last job that ended, for the Finished screen. */
    lastJob: Job | null = null;
    recovery: RecoveryInfo | null = {
        file: MODEL_GCODE,
        progress: 0.62,
        x: 112.4,
        y: 98.1,
        z: 4.2,
        nozzle: 205,
        bed: 60,
        fan: 100,
        speed: 100,
        flow: 100,
        elapsed: 23 * 60 + 41,
    };

    storage: Record<StorageId, FileEntry[]> = { sd: mockSd(), usb: mockUsb() };
    sdInserted = true;
    lastPrinted = "model.gcode";
    selectedFile: FileEntry | null = null;

    wifi = {
        connected: "Workshop" as string | null,
        ip: "192.168.1.57",
        scanning: false,
        networks: [
            { name: "Workshop", quality: "Strong", locked: true },
            { name: "Home-2.4G", quality: "Good", locked: true },
            { name: "Garage_AP", quality: "Good", locked: true },
            { name: "Office Guest", quality: "Weak", locked: true },
            { name: "Neighbour-5G", quality: "Weak", locked: true },
        ] as Network[],
    };

    runout: [boolean, boolean] = [false, false];

    log: LogLine[] = [
        { text: ">>> M115", kind: "cmd" },
        { text: "FIRMWARE_NAME:Marlin 2.1 PROTOCOL_VERSION:1.0", kind: "ok" },
    ];

    private listeners = new Set<() => void>();

    constructor() {
        setInterval(() => this.tick(), 1000);
    }

    /** Subscribe to state changes. Returns an unsubscribe function. */
    subscribe(fn: () => void): () => void {
        this.listeners.add(fn);
        return () => {
            this.listeners.delete(fn);
        };
    }

    private changed() {
        this.listeners.forEach((fn) => fn());
    }

    // ---------------------------------------------------------------- G-code

    /**
     * Send a G-code line to the printer. Mock: logs it to the console and
     * answers with a canned reply.
     */
    send(command: string): void {
        const cmd = command.trim().toUpperCase();
        if (!cmd) return;
        this.pushLog({ text: ">>> " + cmd, kind: "cmd" });
        for (const line of this.mockReply(cmd)) this.pushLog(line);
        this.changed();
    }

    clearLog() {
        this.log = [];
        this.changed();
    }

    private pushLog(line: LogLine) {
        this.log.push(line);
        if (this.log.length > LOG_LENGTH) this.log.splice(0, this.log.length - LOG_LENGTH);
    }

    private mockReply(cmd: string): LogLine[] {
        const ok = (text: string): LogLine => ({ text, kind: "ok" });
        const h = this.heaters;
        const t = (n: number) => n.toFixed(1);
        switch (cmd.split(" ")[0]) {
            case "M105":
                return [
                    ok(
                        `ok T:${t(h.e0.current)} /${t(h.e0.target)} B:${t(h.bed.current)} /${t(h.bed.target)} ` +
                            `T0:${t(h.e0.current)} /${t(h.e0.target)} T1:${t(h.e1.current)} /${t(h.e1.target)}`
                    ),
                ];
            case "M114":
                return [ok(`X:${this.pos.x.toFixed(2)} Y:${this.pos.y.toFixed(2)} Z:${this.pos.z.toFixed(2)} E:0.00`)];
            case "M115":
                return [ok("FIRMWARE_NAME:Marlin 2.1 PROTOCOL_VERSION:1.0")];
            case "M119": {
                const lines: LogLine[] = [ok("Reporting endstop status")];
                const es = this.endstops();
                (["x", "y", "z"] as Axis[]).forEach((a) => {
                    lines.push(
                        es[a][0]
                            ? { text: `${a}_min: TRIGGERED`, kind: "warn" }
                            : ok(`${a}_min: open`)
                    );
                    lines.push(ok(`${a}_max: open`));
                });
                return lines;
            }
            case "M503":
                return [ok("echo: Steps per unit: M92 X80.00 Y80.00 Z400.00 E93.00"), ok("ok")];
            case "G28":
                return [ok("ok")];
            default:
                return [ok("ok")];
        }
    }

    // --------------------------------------------------------------- heaters

    setTarget(id: HeaterId, target: number) {
        const v = clamp(Math.round(target), LIMITS[id].min, LIMITS[id].max);
        this.heaters[id].target = v;
        if (v > 0) this.heatMemory[id] = v;
        if (id === "bed") this.send(`M140 S${v}`);
        else this.send(`M104 S${v} T${id === "e0" ? 0 : 1}`);
    }

    setHeaterOn(id: HeaterId, on: boolean) {
        this.setTarget(id, on ? this.heatMemory[id] : 0);
    }

    /** Change the remembered target without switching the heater on. */
    setMemory(id: HeaterId, target: number) {
        this.heatMemory[id] = clamp(Math.round(target), LIMITS[id].min, LIMITS[id].max);
        this.changed();
    }

    coolDown() {
        this.setTarget("e0", 0);
        this.setTarget("e1", 0);
        this.setTarget("bed", 0);
    }

    isHeating(): boolean {
        return (Object.keys(this.heaters) as HeaterId[]).some((id) => {
            const h = this.heaters[id];
            return h.target > 0 && h.target - h.current > 2;
        });
    }

    // ---------------------------------------------------------------- motion

    home(axes: "" | "XY" | "Z" = "") {
        this.send(axes === "" ? "G28" : axes === "XY" ? "G28 X Y" : "G28 Z");
        if (axes !== "Z") {
            this.pos.x = 0;
            this.pos.y = 0;
        }
        if (axes !== "XY") this.pos.z = 0;
        this.changed();
    }

    jog(axis: Axis, distance: number) {
        const max = this.machine.buildSize[axis];
        const next = round(clamp(this.pos[axis] + distance, 0, max), 2);
        const feed = axis === "z" ? 600 : 3000;
        this.send("G91");
        this.send(`G1 ${axis.toUpperCase()}${distance} F${feed}`);
        this.send("G90");
        this.pos[axis] = next;
        this.changed();
    }

    motorsOff() {
        this.send("M84");
    }

    /**
     * Refresh endstop states. Real printer: send M119 without echoing it to
     * the console and parse the reply. Mock: states follow the position.
     */
    pollEndstops() {
        this.changed();
    }

    endstops(): Record<Axis, [boolean, boolean]> {
        const b = this.machine.buildSize;
        return {
            x: [this.pos.x <= 0, this.pos.x >= b.x],
            y: [this.pos.y <= 0, this.pos.y >= b.y],
            z: [this.pos.z <= 0, this.pos.z >= b.z],
        };
    }

    // -------------------------------------------------------------- filament

    canExtrude(id: "e0" | "e1"): boolean {
        return this.heaters[id].current >= this.machine.extrudeMinTemp;
    }

    extrude(id: "e0" | "e1", mm: number, feed: number) {
        this.send(`T${id === "e0" ? 0 : 1}`);
        this.send("M83");
        this.send(`G1 E${mm} F${feed}`);
        this.extrudedSession += mm;
        this.changed();
    }

    loadFilament(id: "e0" | "e1") {
        this.send(`M701 T${id === "e0" ? 0 : 1}`);
    }

    unloadFilament(id: "e0" | "e1") {
        this.send(`M702 T${id === "e0" ? 0 : 1}`);
    }

    // ----------------------------------------------------------------- files

    deleteFile(file: FileEntry) {
        this.send(`M30 ${file.name}`);
        const drop = (list: FileEntry[]): FileEntry[] =>
            list
                .filter((f) => f !== file)
                .map((f) => (f.children ? { ...f, children: drop(f.children) } : f));
        this.storage = { sd: drop(this.storage.sd), usb: drop(this.storage.usb) };
        if (this.selectedFile === file) this.selectedFile = null;
        this.changed();
    }

    setSdInserted(inserted: boolean) {
        this.sdInserted = inserted;
        this.changed();
    }

    // ------------------------------------------------------------------ jobs

    startPrint(file: FileEntry, progress = 0, elapsed = 0) {
        this.send(`M23 ${file.name}`);
        this.send("M24");
        file.isNew = false;
        this.lastPrinted = file.name;
        if (this.heaters.e0.target === 0) this.setTarget("e0", this.heatMemory.e0);
        if (this.heaters.bed.target === 0) this.setTarget("bed", this.heatMemory.bed);
        this.rates = { speed: 100, flow: 100, fan: 100 };
        this.zOffset = 0;
        this.job = {
            file,
            status: "printing",
            progress,
            elapsed,
            startTargets: { e0: this.heaters.e0.target, bed: this.heaters.bed.target },
        };
        this.changed();
    }

    pause() {
        if (!this.job) return;
        this.send("M25");
        this.job.status = "paused";
        this.changed();
    }

    resume() {
        if (!this.job) return;
        this.send("M24");
        this.job.status = "printing";
        this.changed();
    }

    stop() {
        if (!this.job) return;
        this.send("M524");
        this.endJob("stopped");
    }

    private endJob(status: "finished" | "stopped") {
        if (!this.job) return;
        this.job.status = status;
        this.lastJob = this.job;
        this.job = null;
        this.changed();
    }

    setRate(key: "speed" | "flow" | "fan", value: number) {
        this.rates[key] = value;
        if (key === "speed") this.send(`M220 S${value}`);
        else if (key === "flow") this.send(`M221 S${value}`);
        else this.send(`M106 S${Math.round((value / 100) * 255)}`);
    }

    babystep(newOffset: number) {
        const delta = round(newOffset - this.zOffset, 2);
        this.zOffset = round(newOffset, 2);
        if (delta !== 0) this.send(`M290 Z${delta}`);
        else this.changed();
    }

    swapFilament() {
        this.send("M600");
    }

    setAutosave(on: boolean) {
        this.options.autosave = on;
        this.send(`M413 S${on ? 1 : 0}`);
    }

    setOption<K extends keyof Printer["options"]>(key: K, value: Printer["options"][K]) {
        this.options[key] = value;
        this.changed();
    }

    resumeRecovery() {
        const r = this.recovery;
        if (!r) return;
        this.send("M1000");
        this.recovery = null;
        this.pos = { x: r.x, y: r.y, z: r.z };
        this.startPrint(r.file, r.progress, r.elapsed);
    }

    discardRecovery() {
        this.send("M1000 C");
        this.recovery = null;
        this.changed();
    }

    // -------------------------------------------------------------- settings

    saveSettings() {
        this.send("M500");
    }

    revertSettings() {
        this.send("M501");
    }

    // ------------------------------------------------------------------ wifi

    scanWifi() {
        this.wifi.scanning = true;
        this.changed();
        setTimeout(() => {
            this.wifi.scanning = false;
            this.changed();
        }, 1500);
    }

    connectWifi(name: string) {
        this.wifi.connected = name;
        this.changed();
    }

    // ------------------------------------------------------------ simulation

    private tick() {
        (Object.keys(this.heaters) as HeaterId[]).forEach((id) => {
            const h = this.heaters[id];
            const goal = h.target > 0 ? h.target : AMBIENT;
            const diff = goal - h.current;
            const rate = id === "bed" ? 0.05 : 0.08;
            const step = Math.sign(diff) * Math.min(Math.abs(diff), Math.max(0.3, Math.abs(diff) * rate));
            h.current = round(h.current + step + (Math.random() - 0.5) * 0.2, 1);
            const hist = this.history[id];
            hist.push(h.current);
            if (hist.length > HISTORY_LENGTH) hist.shift();
        });

        const job = this.job;
        if (job && job.status === "printing") {
            job.elapsed += 1;
            const total = job.file.duration || 600;
            job.progress = Math.min(1, job.progress + this.rates.speed / 100 / total);
            this.pos.z = round(this.layerOf(job) * 0.2 + this.zOffset, 2);
            if (job.progress >= 1) {
                this.endJob("finished");
                return;
            }
        }
        this.changed();
    }

    layerOf(job: Job): number {
        const layers = job.file.layers || 1;
        return Math.min(layers, Math.floor(job.progress * layers) + 1);
    }

    /** Remaining time estimate of a running job, seconds. */
    remaining(job: Job): number {
        const total = job.file.duration || 600;
        return ((1 - job.progress) * total * 100) / this.rates.speed;
    }
}

export const printer = new Printer();
