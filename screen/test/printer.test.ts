/*
 * The mock printer model: state changes, the G-code each action emits, and
 * the one-second simulation (heaters, print progress).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FileEntry, HISTORY_LENGTH, Printer } from "../src/core/printer";

let p: Printer;
let sent: () => string[];

beforeEach(() => {
    p = new Printer();
    const spy = vi.spyOn(p, "send");
    sent = () => spy.mock.calls.map((c) => c[0]);
});

const sec = (n = 1) => vi.advanceTimersByTime(n * 1000);
/** n-th newest console line */
const last = (n = 1) => p.log[p.log.length - n];
const file = (name: string) => p.storage.sd.find((f) => f.name === name)!;

describe("console log", () => {
    it("upper-cases, trims and echoes commands with a reply", () => {
        p.send("  m115 ");
        expect(p.log.slice(-2)).toEqual([
            { text: ">>> M115", kind: "cmd" },
            { text: "FIRMWARE_NAME:Marlin 2.1 PROTOCOL_VERSION:1.0", kind: "ok" },
        ]);
    });

    it("ignores empty commands", () => {
        const before = p.log.length;
        p.send("   ");
        expect(p.log).toHaveLength(before);
    });

    it("answers M105 with the heater temperatures", () => {
        p.heaters.e0 = { current: 199.5, target: 200 };
        p.send("M105");
        expect(last().text).toMatch(/^ok T:199\.5 \/200\.0 B:/);
    });

    it("answers M114 with the position", () => {
        p.pos = { x: 1, y: 2.5, z: 0.2 };
        p.send("M114");
        expect(last().text).toBe("X:1.00 Y:2.50 Z:0.20 E:0.00");
    });

    it("answers M119 and flags triggered switches as warnings", () => {
        p.pos = { x: 0, y: 50, z: 50 };
        p.send("M119");
        expect(p.log).toContainEqual({ text: "x_min: TRIGGERED", kind: "warn" });
        expect(p.log).toContainEqual({ text: "y_min: open", kind: "ok" });
    });

    it("answers M503 and unknown commands", () => {
        p.send("M503");
        expect(last(2).text).toMatch(/^echo: Steps per unit/);
        p.send("G4 P0");
        expect(last()).toEqual({ text: "ok", kind: "ok" });
    });

    it("keeps only the newest 18 lines and can be cleared", () => {
        for (let i = 0; i < 20; i++) p.send(`G4 P${i}`);
        expect(p.log).toHaveLength(18);
        expect(last(2).text).toBe(">>> G4 P19");
        p.clearLog();
        expect(p.log).toEqual([]);
    });

    it("notifies subscribers until they unsubscribe", () => {
        const fn = vi.fn();
        const off = p.subscribe(fn);
        p.send("M115");
        expect(fn).toHaveBeenCalledTimes(1);
        off();
        p.send("M115");
        expect(fn).toHaveBeenCalledTimes(1);
    });
});

describe("heaters", () => {
    it("sets targets with M104 / M140 and remembers them", () => {
        p.setTarget("e0", 215.4);
        p.setTarget("e1", 190);
        p.setTarget("bed", 70);
        expect(sent()).toEqual(["M104 S215 T0", "M104 S190 T1", "M140 S70"]);
        expect(p.heaters.e0.target).toBe(215);
        expect(p.heatMemory).toEqual({ e0: 215, e1: 190, bed: 70 });
    });

    it("clamps targets to the heater limits", () => {
        p.setTarget("e0", 400);
        p.setTarget("bed", -5);
        expect(p.heaters.e0.target).toBe(300);
        expect(p.heaters.bed.target).toBe(0);
    });

    it("switching off keeps the remembered target for switching on again", () => {
        p.setTarget("bed", 80);
        p.setHeaterOn("bed", false);
        expect(p.heaters.bed.target).toBe(0);
        expect(p.heatMemory.bed).toBe(80);
        p.setHeaterOn("bed", true);
        expect(p.heaters.bed.target).toBe(80);
    });

    it("setMemory changes the remembered target only, within limits", () => {
        p.setMemory("bed", 500);
        expect(p.heatMemory.bed).toBe(120);
        expect(p.heaters.bed.target).toBe(0);
        expect(sent()).toEqual([]);
    });

    it("coolDown switches every heater off", () => {
        p.setTarget("e0", 200);
        p.coolDown();
        expect(sent().slice(-3)).toEqual(["M104 S0 T0", "M104 S0 T1", "M140 S0"]);
        expect(p.isHeating()).toBe(false);
    });

    it("heats toward the target and cools back to ambient", () => {
        p.setTarget("e0", 200);
        expect(p.isHeating()).toBe(true);
        sec(120);
        expect(p.heaters.e0.current).toBeGreaterThan(195);
        expect(p.isHeating()).toBe(false);
        p.setTarget("e0", 0);
        sec(300);
        expect(p.heaters.e0.current).toBeLessThan(30);
    });

    it("keeps five minutes of temperature history", () => {
        sec(10);
        expect(p.history.e0).toHaveLength(HISTORY_LENGTH);
        expect(p.history.bed).toHaveLength(HISTORY_LENGTH);
    });
});

describe("motion", () => {
    it("homes all axes, XY or Z", () => {
        p.pos = { x: 10, y: 20, z: 30 };
        p.home("Z");
        expect(p.pos).toEqual({ x: 10, y: 20, z: 0 });
        p.home("XY");
        expect(p.pos).toEqual({ x: 0, y: 0, z: 0 });
        p.pos = { x: 5, y: 5, z: 5 };
        p.home();
        expect(p.pos).toEqual({ x: 0, y: 0, z: 0 });
        expect(sent()).toEqual(["G28 Z", "G28 X Y", "G28"]);
    });

    it("jogs in relative mode and clamps to the build volume", () => {
        p.pos = { x: 0, y: 0, z: 0 };
        p.jog("x", 10);
        p.jog("z", 0.1);
        p.jog("y", -50);
        p.jog("x", 500);
        expect(p.pos).toEqual({ x: 220, y: 0, z: 0.1 });
        expect(sent().slice(0, 6)).toEqual(["G91", "G1 X10 F3000", "G90", "G91", "G1 Z0.1 F600", "G90"]);
    });

    it("turns motors off with M84", () => {
        p.motorsOff();
        expect(sent()).toEqual(["M84"]);
    });

    it("reports a MIN endstop triggered at 0 and MAX at the build size", () => {
        p.pos = { x: 0, y: 220, z: 100 };
        expect(p.endstops()).toEqual({ x: [true, false], y: [false, true], z: [false, false] });
    });

    it("pollEndstops notifies subscribers", () => {
        const fn = vi.fn();
        p.subscribe(fn);
        p.pollEndstops();
        expect(fn).toHaveBeenCalled();
    });
});

describe("filament", () => {
    it("allows extrusion only above EXTRUDE_MINTEMP", () => {
        p.heaters.e1.current = 179;
        expect(p.canExtrude("e1")).toBe(false);
        p.heaters.e1.current = 180;
        expect(p.canExtrude("e1")).toBe(true);
    });

    it("extrudes and retracts with relative E moves and counts the session", () => {
        p.extrude("e1", 10, 180);
        p.extrude("e1", -5, 180);
        expect(sent()).toEqual(["T1", "M83", "G1 E10 F180", "T1", "M83", "G1 E-5 F180"]);
        expect(p.extrudedSession).toBe(5);
    });

    it("loads and unloads with M701 / M702", () => {
        p.loadFilament("e0");
        p.unloadFilament("e1");
        expect(sent()).toEqual(["M701 T0", "M702 T1"]);
    });
});

describe("files", () => {
    it("has two pages and a half of SD files and a USB drive", () => {
        expect(p.storage.sd).toHaveLength(16);
        expect(p.storage.usb).toHaveLength(3);
        expect(p.storage.sd[0].children).toHaveLength(14);
    });

    it("deletes a file with M30, also inside folders, and unselects it", () => {
        const f = file("benchy.gcode");
        p.selectedFile = f;
        p.deleteFile(f);
        expect(sent()).toEqual(["M30 benchy.gcode"]);
        expect(p.storage.sd.map((x) => x.name)).not.toContain("benchy.gcode");
        expect(p.selectedFile).toBeNull();

        const nested = p.storage.sd[0].children![0];
        p.deleteFile(nested);
        expect(p.storage.sd[0].children).toHaveLength(13);
    });

    it("tracks the SD card being removed", () => {
        p.setSdInserted(false);
        expect(p.sdInserted).toBe(false);
    });
});

describe("print jobs", () => {
    it("starts a print: selects the file, heats from memory, resets rates", () => {
        const f = file("Soldering Fingers.gcode");
        p.rates.speed = 150;
        p.startPrint(f);
        expect(sent()).toEqual(["M23 Soldering Fingers.gcode", "M24", "M104 S200 T0", "M140 S60"]);
        expect(p.job).toMatchObject({ file: f, status: "printing", progress: 0, elapsed: 0, startTargets: { e0: 200, bed: 60 } });
        expect(f.isNew).toBe(false);
        expect(p.lastPrinted).toBe(f.name);
        expect(p.rates).toEqual({ speed: 100, flow: 100, fan: 100 });
    });

    it("keeps heater targets that are already set", () => {
        p.setTarget("e0", 230);
        p.startPrint(file("model.gcode"));
        expect(p.job!.startTargets.e0).toBe(230);
    });

    it("pauses with M25, resumes with M24 and stops with M524", () => {
        p.startPrint(file("model.gcode"));
        p.pause();
        expect(p.job!.status).toBe("paused");
        p.resume();
        expect(p.job!.status).toBe("printing");
        p.stop();
        expect(p.job).toBeNull();
        expect(p.lastJob!.status).toBe("stopped");
        expect(sent().slice(-3)).toEqual(["M25", "M24", "M524"]);
    });

    it("pause, resume and stop do nothing without a job", () => {
        p.pause();
        p.resume();
        p.stop();
        expect(sent()).toEqual([]);
    });

    it("advances while printing, not while paused", () => {
        p.startPrint(file("model.gcode")); // 38 min, 48 layers
        sec(60);
        const job = p.job!;
        expect(job.elapsed).toBe(60);
        expect(job.progress).toBeCloseTo(60 / (38 * 60), 5);
        expect(p.layerOf(job)).toBe(2);
        expect(p.pos.z).toBeCloseTo(0.4, 5);
        expect(p.remaining(job)).toBeCloseTo(37 * 60, 5);
        p.pause();
        sec(60);
        expect(job.elapsed).toBe(60);
    });

    it("print speed scales progress and the remaining time", () => {
        p.startPrint(file("model.gcode"));
        p.setRate("speed", 200);
        sec(60);
        expect(p.job!.progress).toBeCloseTo(120 / (38 * 60), 5);
        expect(p.remaining(p.job!)).toBeCloseTo((38 * 60 - 120) / 2, 5);
    });

    it("finishes when progress reaches 100 %", () => {
        p.startPrint(file("hinge_test.gcode"), 0.99); // 11 min
        sec(10);
        expect(p.job).toBeNull();
        expect(p.lastJob).toMatchObject({ status: "finished", progress: 1 });
    });

    it("tunes speed, flow and fan with M220 / M221 / M106", () => {
        p.setRate("speed", 120);
        p.setRate("flow", 95);
        p.setRate("fan", 50);
        expect(sent()).toEqual(["M220 S120", "M221 S95", "M106 S128"]);
    });

    it("babysteps Z by the difference to the current offset", () => {
        p.babystep(0.04);
        p.babystep(0.02);
        p.babystep(0.02);
        expect(sent()).toEqual(["M290 Z0.04", "M290 Z-0.02"]);
        expect(p.zOffset).toBe(0.02);
    });

    it("swaps filament with M600 and sets autosave with M413", () => {
        p.swapFilament();
        p.setAutosave(false);
        expect(sent()).toEqual(["M600", "M413 S0"]);
        expect(p.options.autosave).toBe(false);
    });
});

describe("power-loss recovery", () => {
    it("starts with a saved job", () => {
        expect(p.recovery).toMatchObject({ progress: 0.62, z: 4.2 });
    });

    it("resumes with M1000 from the saved position and progress", () => {
        const r = p.recovery!;
        p.resumeRecovery();
        expect(sent()[0]).toBe("M1000");
        expect(p.recovery).toBeNull();
        expect(p.job).toMatchObject({ file: r.file, progress: 0.62, elapsed: r.elapsed });
        expect(p.pos).toEqual({ x: r.x, y: r.y, z: r.z });
    });

    it("discards with M1000 C", () => {
        p.discardRecovery();
        expect(sent()).toEqual(["M1000 C"]);
        expect(p.recovery).toBeNull();
        p.resumeRecovery(); // nothing left to resume
        expect(sent()).toEqual(["M1000 C"]);
    });
});

describe("settings and Wi-Fi", () => {
    it("saves with M500 and reverts with M501", () => {
        p.saveSettings();
        p.revertSettings();
        expect(sent()).toEqual(["M500", "M501"]);
    });

    it("sets screen options", () => {
        p.setOption("warnSound", false);
        p.setOption("language", "Deutsch");
        expect(p.options).toMatchObject({ warnSound: false, language: "Deutsch" });
    });

    it("scans for 1.5 s and connects to a network", () => {
        p.scanWifi();
        expect(p.wifi.scanning).toBe(true);
        vi.advanceTimersByTime(1500);
        expect(p.wifi.scanning).toBe(false);
        p.connectWifi("Garage_AP");
        expect(p.wifi.connected).toBe("Garage_AP");
    });
});

it("model files carry size, time, filament and layers", () => {
    const f: FileEntry = file("model.gcode");
    expect(f).toMatchObject({ type: "file", size: 890 * 1024, duration: 38 * 60, filament: 3.2, layers: 48 });
});
