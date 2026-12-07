// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ACTIVE_INSTRUMENT_KEY, INSTRUMENT_PENDING_KEY, InstrumentProvider, PLAYED_INSTRUMENTS_KEY, useInstrument } from "./InstrumentContext";

let ctx: ReturnType<typeof useInstrument>;
function Probe() {
  ctx = useInstrument();
  return null;
}
const mount = () =>
  render(
    <InstrumentProvider>
      <Probe />
    </InstrumentProvider>,
  );

describe("InstrumentProvider", () => {
  beforeEach(() => localStorage.clear());

  it("an upgraded install with nothing stored is piano, unchosen, and writes nothing", () => {
    localStorage.setItem("ks-experience", "advanced");
    mount();
    expect(ctx.active).toBe("piano");
    expect(ctx.played).toEqual([]);
    expect(ctx.chosen).toBe(false);
    expect(localStorage.getItem(ACTIVE_INSTRUMENT_KEY)).toBeNull();
    expect(localStorage.getItem("ks-experience")).toBe("advanced");
  });

  it("stores a choice, queues it for the account, and keeps the active instrument among those played", async () => {
    mount();
    await act(async () => ctx.choose(["piano"], "piano"));
    expect(ctx.active).toBe("piano");
    expect(localStorage.getItem(ACTIVE_INSTRUMENT_KEY)).toBe("piano");
    expect(JSON.parse(localStorage.getItem(PLAYED_INSTRUMENTS_KEY)!)).toEqual(["piano"]);
    expect(localStorage.getItem(INSTRUMENT_PENDING_KEY)).toBe("1");
    await act(async () => ctx.markSynced());
    expect(localStorage.getItem(INSTRUMENT_PENDING_KEY)).toBeNull();
  });

  it("adopting the account's value does not queue a save", async () => {
    mount();
    await act(async () => ctx.adopt(["piano", "violin"], "violin"));
    // MIDI Portal teaches piano only: an account's string instruments are read as piano.
    expect(ctx.active).toBe("piano");
    expect(ctx.played).toEqual(["piano"]);
    expect(localStorage.getItem(INSTRUMENT_PENDING_KEY)).toBeNull();
  });

  it("reads stored string instruments as piano without rewriting them", () => {
    localStorage.setItem(PLAYED_INSTRUMENTS_KEY, JSON.stringify(["guitar"]));
    localStorage.setItem(ACTIVE_INSTRUMENT_KEY, "guitar");
    mount();
    expect(ctx.active).toBe("piano");
    expect(localStorage.getItem(ACTIVE_INSTRUMENT_KEY)).toBe("guitar");
  });

  it("survives corrupt stored values", () => {
    localStorage.setItem(PLAYED_INSTRUMENTS_KEY, "{not json");
    localStorage.setItem(ACTIVE_INSTRUMENT_KEY, "banjo");
    mount();
    expect(ctx.active).toBe("piano");
    expect(ctx.played).toEqual([]);
  });
});
