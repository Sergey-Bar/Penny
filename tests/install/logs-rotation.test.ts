import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defaultLogDir, rotateLog, rotateLogs } from "../../scripts/service/logs.mjs";

const dirs: string[] = [];
const tempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-logs-"));
  dirs.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("service log rotation", () => {
  it("leaves a file below the size limit alone", () => {
    const dir = tempDir();
    const file = path.join(dir, "out.log");
    fs.writeFileSync(file, "small");
    expect(rotateLog(file, { maxBytes: 100 })).toBe(false);
    expect(fs.readFileSync(file, "utf8")).toBe("small");
  });

  it("copies an oversized log to .1 and empties the live file", () => {
    const dir = tempDir();
    const file = path.join(dir, "out.log");
    fs.writeFileSync(file, "0123456789");
    expect(rotateLog(file, { maxBytes: 5, keep: 3 })).toBe(true);
    expect(fs.readFileSync(file, "utf8")).toBe("");
    expect(fs.readFileSync(`${file}.1`, "utf8")).toBe("0123456789");
  });

  it("shifts older archives and drops the oldest", () => {
    const dir = tempDir();
    const file = path.join(dir, "err.log");
    fs.writeFileSync(file, "new");
    fs.writeFileSync(`${file}.1`, "old1");
    fs.writeFileSync(`${file}.2`, "old2");
    rotateLog(file, { maxBytes: 1, keep: 2 });
    expect(fs.readFileSync(file, "utf8")).toBe("");
    expect(fs.readFileSync(`${file}.1`, "utf8")).toBe("new");
    expect(fs.readFileSync(`${file}.2`, "utf8")).toBe("old1");
  });

  it("rotates both service log files", () => {
    const dir = tempDir();
    fs.writeFileSync(path.join(dir, "out.log"), "out-output");
    fs.writeFileSync(path.join(dir, "err.log"), "err-output");
    expect(rotateLogs(dir, { maxBytes: 1 })).toEqual(["out.log", "err.log"]);
    expect(fs.existsSync(path.join(dir, "out.log.1"))).toBe(true);
    expect(fs.existsSync(path.join(dir, "err.log.1"))).toBe(true);
  });

  it("finds the same log folder the service installers use", () => {
    expect(defaultLogDir("linux", {}, "/home/penny")).toBe(
      path.join("/home/penny", ".local", "state", "penny", "log"),
    );
    expect(defaultLogDir("linux", { XDG_STATE_HOME: "/state" }, "/home/penny")).toBe(
      path.join("/state", "penny", "log"),
    );
    expect(defaultLogDir("darwin", {}, "/Users/penny")).toBe(
      path.join("/Users/penny", "Library", "Logs", "Penny"),
    );
    expect(defaultLogDir("win32", {}, "/Users/penny")).toBeNull();
  });
});
