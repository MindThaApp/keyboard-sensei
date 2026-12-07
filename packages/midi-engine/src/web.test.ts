import { afterEach, describe, expect, it, vi } from "vitest";
import { WebMidiAdapter, isWebMidiSupported } from "./web.js";

interface FakeMidiInput {
  id: string;
  name: string | null;
  manufacturer: string | null;
  onmidimessage: ((event: MIDIMessageEvent) => void) | null;
}

interface FakeMidiAccess {
  inputs: Map<string, FakeMidiInput>;
  onstatechange: (() => void) | null;
}

function makeFakeInput(id: string, name: string | null, manufacturer: string | null = null): FakeMidiInput {
  return { id, name, manufacturer, onmidimessage: null };
}

function stubWebMidi(access: FakeMidiAccess, options: { isSecureContext?: boolean } = {}) {
  const requestMIDIAccess = vi.fn(async () => access);
  vi.stubGlobal("navigator", { requestMIDIAccess });
  vi.stubGlobal("isSecureContext", options.isSecureContext ?? true);
  return { requestMIDIAccess };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isWebMidiSupported / WebMidiAdapter.isSupported", () => {
  it("returns false when navigator is undefined", () => {
    vi.stubGlobal("navigator", undefined);
    vi.stubGlobal("isSecureContext", true);
    expect(isWebMidiSupported()).toBe(false);
    expect(WebMidiAdapter.isSupported()).toBe(false);
  });

  it("returns false when requestMIDIAccess is absent from navigator", () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("isSecureContext", true);
    expect(isWebMidiSupported()).toBe(false);
  });

  it("returns false outside a secure context", () => {
    vi.stubGlobal("navigator", { requestMIDIAccess: vi.fn() });
    vi.stubGlobal("isSecureContext", false);
    expect(isWebMidiSupported()).toBe(false);
  });

  it("returns true when requestMIDIAccess exists in a secure context", () => {
    vi.stubGlobal("navigator", { requestMIDIAccess: vi.fn() });
    vi.stubGlobal("isSecureContext", true);
    expect(isWebMidiSupported()).toBe(true);
    expect(WebMidiAdapter.isSupported()).toBe(true);
  });
});

describe("WebMidiAdapter", () => {
  it("rejects connect() when Web MIDI is unavailable", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("isSecureContext", true);
    const adapter = new WebMidiAdapter();
    await expect(adapter.connect()).rejects.toThrow("Web MIDI is unavailable; use MockMidiAdapter");
  });

  it("returns an empty device list before connect() and after disconnect()", async () => {
    const input = makeFakeInput("in-1", "Stage Piano", "Yamaha");
    const access: FakeMidiAccess = { inputs: new Map([["in-1", input]]), onstatechange: null };
    stubWebMidi(access);

    const adapter = new WebMidiAdapter();
    expect(adapter.listDevices()).toEqual([]);

    await adapter.connect();
    expect(adapter.listDevices()).toEqual([
      { id: "in-1", name: "Stage Piano", manufacturer: "Yamaha" },
    ]);

    adapter.disconnect();
    expect(adapter.listDevices()).toEqual([]);
    expect(input.onmidimessage).toBeNull();
  });

  it("falls back to 'MIDI input' when name is null and omits empty manufacturer", async () => {
    const unnamed = makeFakeInput("in-1", null, null);
    const emptyMfg = makeFakeInput("in-2", "USB Keyboard", "");
    const access: FakeMidiAccess = {
      inputs: new Map([
        ["in-1", unnamed],
        ["in-2", emptyMfg],
      ]),
      onstatechange: null,
    };
    stubWebMidi(access);

    const adapter = new WebMidiAdapter();
    await adapter.connect();

    expect(adapter.listDevices()).toEqual([
      { id: "in-1", name: "MIDI input" },
      { id: "in-2", name: "USB Keyboard" },
    ]);
    expect("manufacturer" in adapter.listDevices()[0]!).toBe(false);
    expect("manufacturer" in adapter.listDevices()[1]!).toBe(false);
  });

  it("dispatches noteon, noteoff (0x80 and 0x90 vel 0), and CC messages from bound inputs", async () => {
    const input = makeFakeInput("in-1", "Controller");
    const access: FakeMidiAccess = { inputs: new Map([["in-1", input]]), onstatechange: null };
    stubWebMidi(access);

    const adapter = new WebMidiAdapter();
    const log: string[] = [];
    adapter.onNoteOn((note, velocity, ts) => log.push(`on:${note}:${velocity}@${ts}`));
    adapter.onNoteOff((note, ts) => log.push(`off:${note}@${ts}`));
    adapter.onControlChange((cc, val, ts) => log.push(`cc:${cc}:${val}@${ts}`));

    await adapter.connect();
    expect(input.onmidimessage).not.toBeNull();

    input.onmidimessage!({ data: new Uint8Array([0x90, 60, 100]), timeStamp: 12.5 } as MIDIMessageEvent);
    input.onmidimessage!({ data: new Uint8Array([0xb0, 64, 127]), timeStamp: 20 } as MIDIMessageEvent);
    input.onmidimessage!({ data: new Uint8Array([0x90, 60, 0]), timeStamp: 55 } as MIDIMessageEvent);
    input.onmidimessage!({ data: new Uint8Array([0x82, 64, 0]), timeStamp: 70 } as MIDIMessageEvent);

    expect(log).toEqual(["on:60:100@12.5", "cc:64:127@20", "off:60@55", "off:64@70"]);
  });

  it("ignores MIDIMessageEvents with null data", async () => {
    const input = makeFakeInput("in-1", "Controller");
    const access: FakeMidiAccess = { inputs: new Map([["in-1", input]]), onstatechange: null };
    stubWebMidi(access);

    const adapter = new WebMidiAdapter();
    const onNote = vi.fn();
    adapter.onNoteOn(onNote);
    await adapter.connect();

    input.onmidimessage!({ data: null, timeStamp: 10 } as unknown as MIDIMessageEvent);
    expect(onNote).not.toHaveBeenCalled();
  });

  it("re-binds replugged inputs and notifies state listeners on onstatechange", async () => {
    const initial = makeFakeInput("in-1", "Old Piano", "Kawai");
    const access: FakeMidiAccess = { inputs: new Map([["in-1", initial]]), onstatechange: null };
    stubWebMidi(access);

    const adapter = new WebMidiAdapter();
    const seenStates: string[][] = [];
    const receivedNotes: number[] = [];
    const unsubscribe = adapter.onStateChange((devices) => seenStates.push(devices.map((d) => d.name)));
    adapter.onNoteOn((note) => receivedNotes.push(note));

    await adapter.connect();

    // Simulate replug: a brand-new MIDIInput object replaces the old one
    const replugged = makeFakeInput("in-2", "Replugged Piano", "Kawai");
    access.inputs.clear();
    access.inputs.set("in-2", replugged);
    access.onstatechange!();

    expect(seenStates).toEqual([["Replugged Piano"]]);
    expect(replugged.onmidimessage).not.toBeNull();

    replugged.onmidimessage!({ data: new Uint8Array([0x90, 69, 95]), timeStamp: 100 } as MIDIMessageEvent);
    expect(receivedNotes).toEqual([69]);

    // Unsubscribed listener no longer receives updates
    unsubscribe();
    access.inputs.clear();
    access.onstatechange!();
    expect(seenStates).toEqual([["Replugged Piano"]]);
  });

  it("allows a state listener to unsubscribe itself during notification without skipping peers", async () => {
    const access: FakeMidiAccess = { inputs: new Map(), onstatechange: null };
    stubWebMidi(access);

    const adapter = new WebMidiAdapter();
    const called: string[] = [];
    let unsubFirst = () => {};
    unsubFirst = adapter.onStateChange(() => {
      called.push("first");
      unsubFirst();
    });
    adapter.onStateChange(() => {
      called.push("second");
    });

    await adapter.connect();
    access.onstatechange!();
    access.onstatechange!();

    expect(called).toEqual(["first", "second", "second"]);
  });
});
