import { describe, expect, it } from "vitest";
import { clamp, cls, duration, fileSize, hms, round } from "../src/core/html";

describe("html helpers", () => {
    it("cls joins truthy class names", () => {
        expect(cls("a", false, null, undefined, "", "b")).toBe("a b");
        expect(cls()).toBe("");
    });

    it("clamp keeps a value in range", () => {
        expect(clamp(5, 0, 10)).toBe(5);
        expect(clamp(-1, 0, 10)).toBe(0);
        expect(clamp(11, 0, 10)).toBe(10);
    });

    it("round removes floating-point noise", () => {
        expect(round(0.1 + 0.2, 2)).toBe(0.3);
        expect(round(2.345, 1)).toBe(2.3);
        expect(round(2.5)).toBe(3);
        expect(round(-0.04, 2)).toBe(-0.04);
    });

    it("hms formats seconds as hh:mm:ss", () => {
        expect(hms(0)).toBe("00:00:00");
        expect(hms(23 * 60 + 41)).toBe("00:23:41");
        expect(hms(3 * 3600 + 5)).toBe("03:00:05");
        expect(hms(59.9)).toBe("00:00:59");
        expect(hms(-5)).toBe("00:00:00");
    });

    it("duration formats minutes and hours", () => {
        expect(duration(14 * 60)).toBe("14 m");
        expect(duration(112 * 60)).toBe("1 h 52 m");
        expect(duration(60 * 60)).toBe("1 h 0 m");
        expect(duration(29)).toBe("0 m");
        expect(duration(-10)).toBe("0 m");
    });

    it("fileSize picks B, KB or MB", () => {
        expect(fileSize(512)).toBe("512 B");
        expect(fileSize(210 * 1024)).toBe("210 KB");
        expect(fileSize(2458 * 1024)).toBe("2.4 MB");
    });
});
