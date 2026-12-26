// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../services/api";
import { createMemoryStore, setOfflineStore, type KeyValueStore } from "./kvStore";
import { cachedBundle } from "./offlineContent";
import { offlineStatus, refreshPendingCount, runOfflineSync, subscribeOfflineStatus, type OfflineStatus } from "./offlineSync";
import { pendingAttempts, queueAttempt } from "./outbox";
import { bundle, goodNotes, tokenFor } from "./testFixtures";

beforeEach(() => {
  setOfflineStore(createMemoryStore());
  localStorage.clear();
  api.clearToken();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("offlineStatus and subscribeOfflineStatus", () => {
  it("notifies subscribers on status updates and stops after unsubscribe", async () => {
    const seen: OfflineStatus[] = [];
    const unsubscribe = subscribeOfflineStatus((next) => seen.push(next));

    api.setToken(tokenFor("user-1"));
    await queueAttempt("user-1", "exercise-01", { performedNotes: goodNotes });
    await refreshPendingCount();
    expect(seen.at(-1)?.pending).toBe(1);

    unsubscribe();
    await queueAttempt("user-1", "exercise-02", { performedNotes: goodNotes });
    await refreshPendingCount();
    expect(seen.at(-1)?.pending).toBe(1);
    expect(offlineStatus().pending).toBe(2);
  });
});

describe("refreshPendingCount", () => {
  it("publishes pending=0 when signed out or token is malformed", async () => {
    await queueAttempt("user-1", "exercise-01", { performedNotes: goodNotes });
    api.clearToken();
    await refreshPendingCount();
    expect(offlineStatus().pending).toBe(0);

    api.setToken("not-a-jwt");
    await refreshPendingCount();
    expect(offlineStatus().pending).toBe(0);
  });

  it("counts only the signed-in account's queued attempts", async () => {
    await queueAttempt("user-1", "exercise-01", { performedNotes: goodNotes });
    await queueAttempt("user-1", "exercise-02", { performedNotes: goodNotes });
    await queueAttempt("user-2", "exercise-01", { performedNotes: goodNotes });

    api.setToken(tokenFor("user-1"));
    await refreshPendingCount();
    expect(offlineStatus().pending).toBe(2);

    api.setToken(tokenFor("user-2"));
    await refreshPendingCount();
    expect(offlineStatus().pending).toBe(1);
  });

  it("falls back to pending=0 when reading the store rejects", async () => {
    api.setToken(tokenFor("user-1"));
    const brokenStore: KeyValueStore = {
      get: async () => { throw new Error("storage unavailable"); },
      set: async () => { throw new Error("storage unavailable"); },
      delete: async () => { throw new Error("storage unavailable"); },
      keys: async () => { throw new Error("storage unavailable"); },
    };
    setOfflineStore(brokenStore);
    await refreshPendingCount();
    expect(offlineStatus().pending).toBe(0);
  });
});

describe("runOfflineSync", () => {
  it("returns null, resets pending to 0, and skips network deps when signed out", async () => {
    const replay = vi.fn();
    const fetchBundle = vi.fn();
    const onReplayed = vi.fn();

    const report = await runOfflineSync({ replay, fetchBundle, onReplayed });
    expect(report).toBeNull();
    expect(offlineStatus().pending).toBe(0);
    expect(replay).not.toHaveBeenCalled();
    expect(fetchBundle).not.toHaveBeenCalled();
    expect(onReplayed).not.toHaveBeenCalled();
  });

  it("flushes outbox, calls onReplayed when sent > 0, syncs bundle, and publishes online=true", async () => {
    api.setToken(tokenFor("user-1"));
    await queueAttempt("user-1", "exercise-01", { performedNotes: goodNotes });
    const replay = vi.fn(async () => "sent" as const);
    const fetchBundle = vi.fn(async () => bundle("hash-sync"));
    const onReplayed = vi.fn();

    const report = await runOfflineSync({ replay, fetchBundle, onReplayed });
    expect(report).toEqual({ sent: 1, rejected: 0, remaining: 0 });
    expect(onReplayed).toHaveBeenCalledWith({ sent: 1, rejected: 0, remaining: 0 });
    expect((await cachedBundle())?.contentHash).toBe("hash-sync");
    expect(offlineStatus()).toEqual({ online: true, pending: 0 });
  });

  it("does not invoke onReplayed when zero attempts were sent", async () => {
    api.setToken(tokenFor("user-1"));
    await queueAttempt("user-1", "exercise-01", { performedNotes: goodNotes });
    const replay = vi.fn(async () => "rejected" as const);
    const fetchBundle = vi.fn(async () => null);
    const onReplayed = vi.fn();

    const report = await runOfflineSync({ replay, fetchBundle, onReplayed });
    expect(report).toEqual({ sent: 0, rejected: 1, remaining: 0 });
    expect(onReplayed).not.toHaveBeenCalled();
    expect(offlineStatus()).toEqual({ online: true, pending: 0 });
  });

  it("publishes online=false when fetchBundle throws an unreachable network error", async () => {
    api.setToken(tokenFor("user-1"));
    await queueAttempt("user-1", "exercise-01", { performedNotes: goodNotes });
    const replay = vi.fn(async () => "retry" as const);
    const fetchBundle = vi.fn(async () => { throw new TypeError("Failed to fetch"); });

    const report = await runOfflineSync({ replay, fetchBundle });
    expect(report).toEqual({ sent: 0, rejected: 0, remaining: 1 });
    expect(offlineStatus()).toEqual({ online: false, pending: 1 });
    expect(await pendingAttempts("user-1")).toHaveLength(1);
  });

  it("keeps online=true when fetchBundle throws a non-unreachable ApiError (e.g. 401)", async () => {
    api.setToken(tokenFor("user-1"));
    // Establish online=true first.
    await runOfflineSync({ replay: async () => "sent", fetchBundle: async () => null });
    expect(offlineStatus().online).toBe(true);

    await runOfflineSync({
      replay: async () => "stop",
      fetchBundle: async () => { throw new api.ApiError("Unauthorized", 401); },
    });
    expect(offlineStatus().online).toBe(true);
  });

  it("publishes online=false when fetchBundle throws a gateway ApiError (503)", async () => {
    api.setToken(tokenFor("user-1"));
    await runOfflineSync({ replay: async () => "sent", fetchBundle: async () => null });
    expect(offlineStatus().online).toBe(true);

    await runOfflineSync({
      replay: async () => "retry",
      fetchBundle: async () => { throw new api.ApiError("Service Unavailable", 503); },
    });
    expect(offlineStatus().online).toBe(false);
  });

  it("publishes online=false and refreshes pending count when replay itself throws an unreachable error", async () => {
    api.setToken(tokenFor("user-1"));
    await queueAttempt("user-1", "exercise-01", { performedNotes: goodNotes });
    const fetchBundle = vi.fn(async () => null);

    const report = await runOfflineSync({
      replay: async () => { throw new TypeError("NetworkError"); },
      fetchBundle,
    });
    expect(report).toBeNull();
    expect(fetchBundle).not.toHaveBeenCalled();
    expect(offlineStatus()).toEqual({ online: false, pending: 1 });
  });
});

describe("startOfflineSync lifecycle listeners", () => {
  it("installs window/document/outbox listeners once and responds to offline, online, visibilitychange, and outbox changes", async () => {
    vi.resetModules();
    const fetchMock = vi.fn(async () => new Response(null, { status: 304 }));
    vi.stubGlobal("fetch", fetchMock);

    const kv = await import("./kvStore");
    const outbox = await import("./outbox");
    const sync = await import("./offlineSync");
    const apiMod = await import("../services/api");

    kv.setOfflineStore(kv.createMemoryStore());
    apiMod.setToken(tokenFor("user-life"));

    const addWinSpy = vi.spyOn(window, "addEventListener");
    const addDocSpy = vi.spyOn(document, "addEventListener");

    sync.startOfflineSync();
    sync.startOfflineSync(); // second call must be a no-op

    expect(addWinSpy.mock.calls.filter(([evt]) => evt === "online")).toHaveLength(1);
    expect(addWinSpy.mock.calls.filter(([evt]) => evt === "offline")).toHaveLength(1);
    expect(addDocSpy.mock.calls.filter(([evt]) => evt === "visibilitychange")).toHaveLength(1);

    // Wait for initial startup run
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    // Offline event flips status to online=false without triggering a fetch
    window.dispatchEvent(new Event("offline"));
    expect(sync.offlineStatus().online).toBe(false);

    // Online event flips status to online=true and runs sync
    window.dispatchEvent(new Event("online"));
    expect(sync.offlineStatus().online).toBe(true);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    // visibilitychange when hidden does not trigger sync
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await new Promise((r) => setTimeout(r, 10));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // visibilitychange when visible triggers sync
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));

    // Queueing an attempt updates pending count via onOutboxChange
    await outbox.queueAttempt("user-life", "exercise-01", { performedNotes: goodNotes });
    await vi.waitFor(() => expect(sync.offlineStatus().pending).toBe(1));
  });
});
