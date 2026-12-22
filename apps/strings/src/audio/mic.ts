import { DEFAULT_MIC_LATENCY_MS, FrameAnalyser, NoteTracker, type AnalysisFrame, type DetectedNote, type SegmentEvent } from "@keyboard-sensei/audio-analysis";

/**
 * Microphone capture. Audio is analysed on this device only: the worklet hands raw blocks to
 * the page, they go straight into the analyser, and nothing is stored or sent anywhere.
 */

/** Hands over blocks of 512 samples with the audio-clock time of their first sample. */
const WORKLET = `class Tap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(512); this.n = 0; this.t = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      if (this.n === 0) this.t = currentTime;
      this.b.set(ch, this.n); this.n += ch.length;
      if (this.n >= 512) { this.port.postMessage({ t: this.t, b: this.b.slice(0) }); this.n = 0; }
    }
    return true;
  }
}
registerProcessor("tap", Tap);`;

export type MicErrorKind = "unsupported" | "denied" | "not-found" | "failed";
export class MicError extends Error {
  constructor(readonly kind: MicErrorKind, message: string) {
    super(message);
  }
}

export function micErrorFrom(e: unknown): MicError {
  const name = typeof e === "object" && e && "name" in e ? String((e as { name: unknown }).name) : "";
  if (name === "NotAllowedError" || name === "SecurityError") return new MicError("denied", "Microphone access is blocked.");
  if (name === "NotFoundError" || name === "OverconstrainedError") return new MicError("not-found", "No microphone was found.");
  return new MicError("failed", "The microphone could not be started.");
}

export interface MicSession {
  /** Audio-context time in seconds. */
  now(): number;
  sampleRate: number;
  /** The live microphone stream (used only for optional on-device recording). */
  stream: MediaStream;
  /** Best guess at how late a note played on the beat reaches the analyser, ms. */
  estimatedLatencyMs(): number;
  /** Schedules a metronome click at an audio-context time (seconds). */
  click(at: number, accent: boolean): void;
  stop(): void;
}

export interface MicHandlers {
  onFrame?(frame: AnalysisFrame): void;
  /** Raw samples with the audio-context time of the first one. Used by the microphone check only. */
  onSamples?(samples: Float32Array, startS: number): void;
}

export interface MicOptions {
  profile: "violin" | "tuner";
  /** Noise gate from the microphone check, dBFS. */
  gateDb?: number;
  deviceId?: string;
}

export async function listMics(): Promise<{ id: string; label: string }[]> {
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((d) => d.kind === "audioinput" && d.deviceId && d.label).map((d) => ({ id: d.deviceId, label: d.label }));
  } catch {
    return [];
  }
}

export function clickAt(ctx: AudioContext, at: number, accent: boolean): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = accent ? 1500 : 1000;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.4, at + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + 0.08);
}

async function getStream(deviceId?: string): Promise<MediaStream> {
  const audio: MediaTrackConstraints = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 };
  if (!deviceId) return navigator.mediaDevices.getUserMedia({ audio });
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { ...audio, deviceId: { exact: deviceId } } });
  } catch (e) {
    // The chosen microphone was unplugged: use the default one instead.
    if (micErrorFrom(e).kind !== "not-found") throw e;
    return navigator.mediaDevices.getUserMedia({ audio });
  }
}

/** Opens the mic with voice processing off (it removes harmonics the pitch tracker needs). */
export async function openMic(handlers: MicHandlers, options: MicOptions): Promise<MicSession> {
  if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined") {
    throw new MicError("unsupported", "This browser cannot listen to the microphone.");
  }
  let stream: MediaStream;
  try {
    stream = await getStream(options.deviceId);
  } catch (e) {
    throw micErrorFrom(e);
  }
  let ctx: AudioContext | null = null;
  try {
    const audio = (ctx = new AudioContext({ latencyHint: "interactive" }));
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    await audio.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    let analyser: FrameAnalyser | null = null;
    const node = new AudioWorkletNode(audio, "tap", { numberOfOutputs: 0 });
    node.port.onmessage = ({ data }: MessageEvent<{ t: number; b: Float32Array }>) => {
      handlers.onSamples?.(data.b, data.t);
      if (!handlers.onFrame) return;
      // The analyser's clock starts at the first block's own time, so frames line up with scheduled clicks.
      analyser ??= new FrameAnalyser({ sampleRate: audio.sampleRate, profile: options.profile, gateDb: options.gateDb, startTime: data.t });
      for (const f of analyser.push(data.b)) handlers.onFrame(f);
    };
    audio.createMediaStreamSource(stream).connect(node);
    await audio.resume();
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    navigator.wakeLock?.request("screen").then((l) => { if (stopped) void l.release(); else lock = l; }, () => undefined);
    return {
      now: () => audio.currentTime,
      sampleRate: audio.sampleRate,
      stream,
      estimatedLatencyMs: () => Math.round((audio.outputLatency || audio.baseLatency || 0) * 1000 + DEFAULT_MIC_LATENCY_MS),
      click: (at, accent) => clickAt(audio, at, accent),
      stop() {
        if (stopped) return;
        stopped = true;
        node.port.onmessage = null;
        stream.getTracks().forEach((t) => t.stop());
        void lock?.release();
        void audio.close();
      },
    };
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    void ctx?.close();
    throw micErrorFrom(e);
  }
}

export { NoteTracker };
export type { DetectedNote, SegmentEvent };
