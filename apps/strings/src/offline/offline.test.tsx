import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { App } from "../ui/App";
import { isOnline, useOnlineStatus } from "./network";

const PUBLIC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../public");

function setNavigatorOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    value,
  });
}

function StatusProbe() {
  const online = useOnlineStatus();
  return <output data-testid="net">{online ? "online" : "offline"}</output>;
}

interface MockCache {
  store: Map<string, Response>;
  addAll: ReturnType<typeof vi.fn>;
  match: ReturnType<typeof vi.fn>;
  put: ReturnType<typeof vi.fn>;
}

function loadServiceWorker(fetchImpl: (req: Request) => Promise<Response>) {
  const listeners = new Map<string, (ev: unknown) => void>();
  const buckets = new Map<string, MockCache>();

  const makeBucket = (seed: Record<string, Response> = {}): MockCache => {
    const store = new Map<string, Response>(Object.entries(seed));
    return {
      store,
      addAll: vi.fn(async (urls: string[]) => {
        for (const u of urls) {
          store.set(u, new Response(`cached:${u}`, { status: 200 }));
        }
      }),
      match: vi.fn(async (req: string | Request) => {
        const key = typeof req === "string" ? req : req.url;
        return store.get(key);
      }),
      put: vi.fn(async (req: string | Request, res: Response) => {
        const key = typeof req === "string" ? req : req.url;
        store.set(key, res);
      }),
    };
  };

  const caches = {
    open: vi.fn(async (name: string) => {
      if (!buckets.has(name)) buckets.set(name, makeBucket());
      return buckets.get(name)!;
    }),
    keys: vi.fn(async () => [...buckets.keys()]),
    delete: vi.fn(async (name: string) => buckets.delete(name)),
  };

  const skipWaiting = vi.fn(() => Promise.resolve());
  const claim = vi.fn(() => Promise.resolve());
  const selfObj = {
    location: { origin: "https://strings.example" },
    skipWaiting,
    clients: { claim },
    addEventListener: (type: string, cb: (ev: unknown) => void) => listeners.set(type, cb),
  };

  const source = readFileSync(resolve(PUBLIC_DIR, "sw.js"), "utf8");
  vm.runInNewContext(source, {
    self: selfObj,
    caches,
    fetch: fetchImpl,
    URL,
    Response,
  });

  return { listeners, buckets, caches, skipWaiting, claim, makeBucket };
}

afterEach(() => {
  cleanup();
  setNavigatorOnline(true);
});

describe("network connectivity helpers", () => {
  it("reports navigator.onLine accurately", () => {
    setNavigatorOnline(true);
    expect(isOnline()).toBe(true);
    setNavigatorOnline(false);
    expect(isOnline()).toBe(false);
  });

  it("tracks online/offline events and cleans up listeners on unmount", () => {
    const removeSpy = vi.spyOn(window, "removeEventListener");
    setNavigatorOnline(true);
    const { unmount } = render(<StatusProbe />);
    expect(screen.getByTestId("net").textContent).toBe("online");

    act(() => {
      setNavigatorOnline(false);
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByTestId("net").textContent).toBe("offline");

    act(() => {
      setNavigatorOnline(true);
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getByTestId("net").textContent).toBe("online");

    unmount();
    expect(removeSpy).toHaveBeenCalledWith("online", expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith("offline", expect.any(Function));
    removeSpy.mockRestore();
  });
});

describe("App offline indicator", () => {
  it("hides the offline badge while online and shows it when offline", () => {
    setNavigatorOnline(true);
    render(<App />);
    expect(screen.queryByRole("status")).toBeNull();

    act(() => {
      setNavigatorOnline(false);
      window.dispatchEvent(new Event("offline"));
    });
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Offline");

    act(() => {
      setNavigatorOnline(true);
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows the offline badge immediately when launched offline", () => {
    setNavigatorOnline(false);
    render(<App />);
    expect(screen.getByRole("status").textContent).toContain("Offline");
  });
});

describe("PWA manifest and service worker offline contract", () => {
  it("ships a valid web manifest with existing icon files", () => {
    const raw = readFileSync(resolve(PUBLIC_DIR, "manifest.webmanifest"), "utf8");
    const manifest = JSON.parse(raw) as {
      name: string;
      short_name: string;
      start_url: string;
      scope: string;
      display: string;
      icons: Array<{ src: string }>;
    };
    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBe("./");
    expect(manifest.scope).toBe("./");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons) {
      expect(existsSync(resolve(PUBLIC_DIR, icon.src))).toBe(true);
    }
  });

  it("precaches shell assets on install and removes outdated caches on activate", async () => {
    const sw = loadServiceWorker(async () => new Response("ok"));
    sw.buckets.set("strings-portal-v1", sw.makeBucket());

    const installPromises: Promise<unknown>[] = [];
    sw.listeners.get("install")!({ waitUntil: (p: Promise<unknown>) => installPromises.push(p) });
    await Promise.all(installPromises);

    expect(sw.skipWaiting).toHaveBeenCalledTimes(1);
    const activeCache = sw.buckets.get("strings-portal-v2");
    expect(activeCache).toBeDefined();
    expect(activeCache!.addAll).toHaveBeenCalledWith(["./", "./index.html", "./manifest.webmanifest", "./icon.svg"]);

    const activatePromises: Promise<unknown>[] = [];
    sw.listeners.get("activate")!({ waitUntil: (p: Promise<unknown>) => activatePromises.push(p) });
    await Promise.all(activatePromises);

    expect(sw.buckets.has("strings-portal-v1")).toBe(false);
    expect(sw.buckets.has("strings-portal-v2")).toBe(true);
    expect(sw.claim).toHaveBeenCalledTimes(1);
  });

  it("ignores non-GET and cross-origin fetches", () => {
    const sw = loadServiceWorker(async () => new Response("ok"));
    const fetchListener = sw.listeners.get("fetch")!;

    const respondPost = vi.fn();
    fetchListener({
      request: { method: "POST", url: "https://strings.example/api" },
      respondWith: respondPost,
    });
    expect(respondPost).not.toHaveBeenCalled();

    const respondCross = vi.fn();
    fetchListener({
      request: { method: "GET", url: "https://other.example/asset.js" },
      respondWith: respondCross,
    });
    expect(respondCross).not.toHaveBeenCalled();
  });

  it("serves cached assets offline, falls back to shell on offline navigation, and returns 503 on uncached miss", async () => {
    const sw = loadServiceWorker(async () => Promise.reject(new TypeError("network down")));
    const installPromises: Promise<unknown>[] = [];
    sw.listeners.get("install")!({ waitUntil: (p: Promise<unknown>) => installPromises.push(p) });
    await Promise.all(installPromises);

    const cache = sw.buckets.get("strings-portal-v2")!;
    cache.store.set("https://strings.example/assets/app.js", new Response("console.log('cached')", { status: 200 }));

    const fetchListener = sw.listeners.get("fetch")!;

    // 1. Cached asset served offline
    let assetPromise: Promise<Response> | undefined;
    fetchListener({
      request: { method: "GET", url: "https://strings.example/assets/app.js", mode: "cors" },
      respondWith: (p: Promise<Response>) => { assetPromise = p; },
    });
    const assetRes = await assetPromise!;
    expect(assetRes.status).toBe(200);
    expect(await assetRes.text()).toBe("console.log('cached')");

    // 2. Offline navigation falls back to precached "./" shell
    let navPromise: Promise<Response> | undefined;
    fetchListener({
      request: { method: "GET", url: "https://strings.example/lesson/1", mode: "navigate" },
      respondWith: (p: Promise<Response>) => { navPromise = p; },
    });
    const navRes = await navPromise!;
    expect(navRes.status).toBe(200);
    expect(await navRes.text()).toBe("cached:./");

    // 3. Uncached non-navigation miss returns 503 Response instead of undefined
    let missPromise: Promise<Response> | undefined;
    fetchListener({
      request: { method: "GET", url: "https://strings.example/missing.json", mode: "cors" },
      respondWith: (p: Promise<Response>) => { missPromise = p; },
    });
    const missRes = await missPromise!;
    expect(missRes.status).toBe(503);
  });
});
