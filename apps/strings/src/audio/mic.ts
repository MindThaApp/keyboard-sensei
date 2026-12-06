import { FrameAnalyser, NoteTracker, type AnalysisFrame, type DetectedNote, type SegmentEvent } from "@keyboard-sensei/audio-analysis";

/**
 * Microphone capture. Audio is analysed on this device only: the worklet hands raw blocks to
 * the page, they go straight into the analyser, and nothing is stored or sent anywhere.
 */

const WORKLET = `class Tap extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0] && inputs[0][0]; if (ch) this.port.postMessage(ch.slice(0)); return true; }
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
  /** The live microphone stream (used only for optional on-device recording). */
  stream: MediaStream;
  /** Schedules a metronome click at an audio-context time (seconds). */
  click(at: number, accent: boolean): void;
  stop(): void;
}

export interface MicHandlers {
  onFrame(frame: AnalysisFrame): void;
}

/** Opens the mic with voice processing off (it removes harmonics the pitch tracker needs). */
export async function openMic(handlers: MicHandlers, profile: "violin" | "tuner"): Promise<MicSession> {
  if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined") {
    throw new MicError("unsupported", "This browser cannot listen to the microphone.");
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    });
  } catch (e) {
    throw micErrorFrom(e);
  }
  try {
    const ctx = new AudioContext({ latencyHint: "interactive" });
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const analyser = new FrameAnalyser({ sampleRate: ctx.sampleRate, profile, startTime: ctx.currentTime });
    const node = new AudioWorkletNode(ctx, "tap", { numberOfOutputs: 0 });
    node.port.onmessage = (ev: MessageEvent<Float32Array>) => {
      for (const f of analyser.push(ev.data)) handlers.onFrame(f);
    };
    ctx.createMediaStreamSource(stream).connect(node);
    await ctx.resume();
    return {
      now: () => ctx.currentTime,
      stream,
      click(at, accent) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = accent ? 1500 : 1000;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.4, at + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
        osc.connect(gain).connect(ctx.destination);
        osc.start(at);
        osc.stop(at + 0.08);
      },
      stop() {
        node.port.onmessage = null;
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
      },
    };
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    throw micErrorFrom(e);
  }
}

export { NoteTracker };
export type { DetectedNote, SegmentEvent };
