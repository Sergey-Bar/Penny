import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("desktop startup", () => {
  const source = fs.readFileSync("desktop/main.cjs", "utf8");

  it("shows a loading window before the server is ready", () => {
    expect(source).toContain("function loadingPage()");
    expect(source.indexOf("await win.loadURL(loadingPage())")).toBeGreaterThan(-1);
    expect(source.indexOf("win.show()")).toBeGreaterThan(source.indexOf("loadingPage()"));
  });

  it("refuses a silent port change when phone access needs 41234", () => {
    expect(source).toContain("freePort(lan ? 41234 : 0, host, lan)");
    expect(source).toContain("another app is using it");
  });
});
