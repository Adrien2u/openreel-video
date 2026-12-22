import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const handle = vi.fn();
const on = vi.fn();
vi.mock("electron", () => ({
  app: { isPackaged: true, on: vi.fn(), once: vi.fn(), quit: vi.fn() },
  BrowserWindow: { getAllWindows: () => [] },
  ipcMain: { handle },
}));
const mockUpdater: Record<string, unknown> = {
  on,
  checkForUpdates: vi.fn().mockResolvedValue(undefined),
  downloadUpdate: vi.fn(),
  allowPrerelease: false,
};
vi.mock("electron-updater", () => ({ autoUpdater: mockUpdater }));

describe("initAutoUpdater", () => {
  const originalResourcesPath = process.resourcesPath;
  let resources: string;
  const setResourcesPath = (value: string | undefined) =>
    Object.defineProperty(process, "resourcesPath", { value, configurable: true, writable: true });

  beforeEach(() => {
    handle.mockClear();
    on.mockClear();
    resources = mkdtempSync(join(tmpdir(), "openreel-updater-"));
    writeFileSync(join(resources, "app-update.yml"), "provider: generic\n");
    setResourcesPath(resources);
  });

  afterEach(() => {
    setResourcesPath(originalResourcesPath);
    rmSync(resources, { recursive: true, force: true });
  });

  it("does nothing in a build packaged without an update feed", async () => {
    rmSync(join(resources, "app-update.yml"));
    const { initAutoUpdater } = await import("./updater");
    initAutoUpdater();
    await new Promise((r) => setTimeout(r, 20));
    expect(handle).not.toHaveBeenCalled();
    expect(on).not.toHaveBeenCalled();
  });

  it("wires electron-updater exactly once however many windows are shown", async () => {
    const { initAutoUpdater } = await import("./updater");
    initAutoUpdater();
    initAutoUpdater();
    initAutoUpdater();
    await vi.waitFor(() => expect(handle).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(handle).toHaveBeenCalledTimes(2);
    expect(on).toHaveBeenCalledTimes(6);
  });

  it("does not force allowPrerelease, so stable installs stay on stable releases", async () => {
    const { initAutoUpdater } = await import("./updater");
    initAutoUpdater();
    await vi.waitFor(() => expect(mockUpdater.autoDownload).toBe(false));
    expect(mockUpdater.allowPrerelease).toBe(false);
  });
});
