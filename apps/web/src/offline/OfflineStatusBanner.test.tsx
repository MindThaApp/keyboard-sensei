// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OfflineStatus } from "./offlineSync";
import type { FlushReport } from "./outbox";

let authenticatedState = true;
let currentStatus: OfflineStatus = { online: true, pending: 0 };
const statusListeners = new Set<(status: OfflineStatus) => void>();
const runOfflineSyncMock = vi.fn<(...args: unknown[]) => Promise<FlushReport | null>>();
const startOfflineSyncMock = vi.fn();
const loadAllMock = vi.fn();
let progressLoaded = false;

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({ authenticated: authenticatedState }),
}));

vi.mock("../state/progressStore", () => ({
  useProgressStore: {
    getState: () => ({ loaded: progressLoaded, loadAll: loadAllMock }),
  },
}));

vi.mock("./offlineSync", () => ({
  offlineStatus: () => currentStatus,
  subscribeOfflineStatus: (listener: (status: OfflineStatus) => void) => {
    statusListeners.add(listener);
    return () => statusListeners.delete(listener);
  },
  startOfflineSync: (...args: unknown[]) => startOfflineSyncMock(...args),
  runOfflineSync: (...args: unknown[]) => runOfflineSyncMock(...args),
}));

import OfflineStatusBanner from "./OfflineStatusBanner";

const emitStatus = (next: OfflineStatus) => {
  currentStatus = next;
  act(() => {
    for (const listener of statusListeners) listener(next);
  });
};

beforeEach(() => {
  authenticatedState = true;
  currentStatus = { online: true, pending: 0 };
  statusListeners.clear();
  progressLoaded = false;
  runOfflineSyncMock.mockReset().mockResolvedValue(null);
  startOfflineSyncMock.mockReset();
  loadAllMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("OfflineStatusBanner", () => {
  it("renders nothing when unauthenticated even if offline with pending attempts", () => {
    authenticatedState = false;
    currentStatus = { online: false, pending: 2 };
    const { container } = render(<OfflineStatusBanner />);
    expect(container.innerHTML).toBe("");
    expect(runOfflineSyncMock).not.toHaveBeenCalled();
  });

  it("renders nothing when authenticated, online, and nothing is pending", () => {
    const { container } = render(<OfflineStatusBanner />);
    expect(container.innerHTML).toBe("");
    expect(startOfflineSyncMock).toHaveBeenCalledTimes(1);
    expect(runOfflineSyncMock).toHaveBeenCalledTimes(1);
  });

  it("shows the offline idle notice when offline with zero pending attempts", () => {
    currentStatus = { online: false, pending: 0 };
    render(<OfflineStatusBanner />);
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("You're offline. Downloaded lessons still work");
  });

  it("shows singular and plural offline pending counts when offline with queued attempts", () => {
    currentStatus = { online: false, pending: 1 };
    render(<OfflineStatusBanner />);
    expect(screen.getByRole("status").textContent).toContain("1 attempt is saved on this device");

    emitStatus({ online: false, pending: 3 });
    expect(screen.getByRole("status").textContent).toContain("3 attempts are saved on this device");
  });

  it("shows singular and plural waiting counts when online with queued attempts", () => {
    currentStatus = { online: true, pending: 1 };
    render(<OfflineStatusBanner />);
    expect(screen.getByRole("status").textContent).toContain("1 attempt is waiting to sync.");

    emitStatus({ online: true, pending: 4 });
    expect(screen.getByRole("status").textContent).toContain("4 attempts are waiting to sync.");
  });

  it("appears when going offline and hides again once back online with 0 pending", () => {
    const { container } = render(<OfflineStatusBanner />);
    expect(container.innerHTML).toBe("");

    emitStatus({ online: false, pending: 0 });
    expect(screen.getByRole("status")).toBeTruthy();

    emitStatus({ online: true, pending: 1 });
    expect(screen.getByRole("status").textContent).toContain("waiting to sync");

    emitStatus({ online: true, pending: 0 });
    expect(container.innerHTML).toBe("");
  });

  it("re-runs offline sync on sign-in and refreshes progress only when the store is loaded", () => {
    authenticatedState = false;
    const { rerender } = render(<OfflineStatusBanner />);
    expect(runOfflineSyncMock).not.toHaveBeenCalled();

    authenticatedState = true;
    rerender(<OfflineStatusBanner />);
    expect(runOfflineSyncMock).toHaveBeenCalledTimes(1);

    const opts = runOfflineSyncMock.mock.calls[0]?.[0] as { onReplayed?: () => void };
    expect(typeof opts?.onReplayed).toBe("function");

    progressLoaded = false;
    opts.onReplayed?.();
    expect(loadAllMock).not.toHaveBeenCalled();

    progressLoaded = true;
    opts.onReplayed?.();
    expect(loadAllMock).toHaveBeenCalledTimes(1);
  });
});
