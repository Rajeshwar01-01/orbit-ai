import { useCallback, useEffect, useRef, useState } from "react";
import { voiceNote } from "../lib/voiceAudio";

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((e: {
        resultIndex: number;
        results: { length: number; [index: number]: RecognitionResult };
      }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type VoiceWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export function useVoice(
  onTranscript: (text: string) => void,
  onError: (text: string) => void,
  onRecording: (file: File) => void,
) {
  const [phase, setPhase] = useState<"idle" | "listening" | "requesting" | "recording" | "encoding">("idle");
  const ref = useRef<Recognition | null>(null);
  const recording = useRef<MediaRecorder | null>(null);
  const pending = useRef<AbortController | null>(null);
  const deadline = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const Constructor = (window as VoiceWindow).SpeechRecognition ?? (window as VoiceWindow).webkitSpeechRecognition;
  const canRecord = typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof window.MediaRecorder === "function" && typeof window.OfflineAudioContext === "function";
  const callbacks = useRef({ onTranscript, onError, onRecording });
  callbacks.current = { onTranscript, onError, onRecording };
  const discardRecording = useCallback(() => {
    clearTimeout(deadline.current);
    pending.current?.abort();
    pending.current = null;
    const active = recording.current;
    recording.current = null;
    if (!active) return;
    active.onstop = active.onerror = active.ondataavailable = null;
    if (active.state !== "inactive") active.stop();
    for (const track of active.stream.getTracks()) track.stop();
  }, []);
  useEffect(
    () => () => {
      const recognition = ref.current;
      ref.current = null;
      if (recognition) {
        recognition.onresult = recognition.onerror = recognition.onend = null;
        recognition.abort();
      }
      discardRecording();
    },
    [discardRecording],
  );
  const stop = useCallback(() => {
    const recognition = ref.current;
    ref.current = null;
    if (recognition) {
      recognition.onresult = recognition.onerror = recognition.onend = null;
      recognition.abort();
    }
    discardRecording();
    setPhase("idle");
  }, [discardRecording]);

  async function record() {
    if (recording.current && phase === "recording") {
      recording.current.stop();
      setPhase("encoding");
      return;
    }
    if (ref.current || pending.current) return;
    if (!canRecord) {
      callbacks.current.onError(window.isSecureContext
        ? "Audio recording is unavailable in this browser. Try Chrome, Edge, Firefox, or Safari."
        : "Open Orbit using HTTPS or localhost to use the microphone.");
      return;
    }
    const session = new AbortController();
    pending.current = session;
    setPhase("requesting");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true } });
      if (session.signal.aborted) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      const parts: Blob[] = [];
      let bytes = 0;
      recorder.ondataavailable = event => {
        if (!event.data.size) return;
        parts.push(event.data);
        bytes += event.data.size;
        if (bytes >= 5 * 1024 * 1024 && recorder.state !== "inactive") {
          recorder.stop();
          setPhase("encoding");
        }
      };
      recorder.onerror = () => {
        discardRecording();
        setPhase("idle");
        callbacks.current.onError("The microphone stopped recording. Check the input device and try again.");
      };
      recorder.onstop = async () => {
        clearTimeout(deadline.current);
        if (!session.signal.aborted) setPhase("encoding");
        recorder.stream.getTracks().forEach(track => track.stop());
        try {
          const file = await voiceNote(parts);
          if (!session.signal.aborted) callbacks.current.onRecording(file);
        } catch {
          if (!session.signal.aborted) callbacks.current.onError("Orbit could not encode this recording. Try a shorter recording or import a WAV file.");
        } finally {
          if (pending.current === session) {
            discardRecording();
            setPhase("idle");
          }
        }
      };
      recording.current = recorder;
      recorder.start(1000);
      deadline.current = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 150000);
      setPhase("recording");
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      if (!session.signal.aborted) {
        discardRecording();
        setPhase("idle");
        callbacks.current.onError(error instanceof DOMException && error.name === "NotAllowedError"
          ? "Allow microphone access in your browser settings and try again."
          : "Orbit could not record from this microphone. Check that the device is connected and available.");
      }
    }
  }

  const toggle = useCallback(() => {
    if (ref.current) {
      try { ref.current.stop(); }
      catch { stop(); }
      return;
    }
    if (pending.current) return;
    if (!Constructor) {
      callbacks.current.onError(
        "Dictation is unavailable here. Choose Record audio to attach a voice note.",
      );
      return;
    }
    try {
      const recognition = new Constructor();
      ref.current = recognition;
      recognition.lang = navigator.language || "en-US";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        if (ref.current !== recognition) return;
        const segments: string[] = [];
        for (let i = event.resultIndex; i < event.results.length; i++)
          if (event.results[i].isFinal) segments.push(event.results[i][0].transcript.trim());
        const text = segments.filter(Boolean).join(" ");
        if (text) callbacks.current.onTranscript(text);
      };
      recognition.onend = () => {
        if (ref.current !== recognition) return;
        ref.current = null;
        setPhase("idle");
      };
      recognition.onerror = ({ error }) => {
        if (ref.current !== recognition) return;
        recognition.onend?.();
        if (error === "aborted") return;
        callbacks.current.onError(error === "not-allowed" ? "Allow microphone access in your browser settings and try again."
          : error === "audio-capture" ? "No microphone is available. Check the input device."
          : error === "no-speech" ? "No speech detected. Try dictating again."
          : "The browser’s dictation service is unavailable. Choose Record audio to attach a voice note.");
      };
      recognition.start();
      setPhase("listening");
    } catch {
      ref.current = null;
      callbacks.current.onError("Could not start dictation. Try Record audio or check your microphone settings.");
    }
  }, [Constructor, stop]);
  return { supported: !!Constructor, phase, active: phase !== "idle", toggle, stop, record };
}
