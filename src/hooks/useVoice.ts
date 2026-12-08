import { useCallback, useEffect, useRef, useState } from "react";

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
) {
  const [listening, setListening] = useState(false);
  const ref = useRef<Recognition | null>(null);
  const callbacks = useRef({ onTranscript, onError });
  callbacks.current = { onTranscript, onError };
  const supported =
    typeof window !== "undefined" &&
    !!(
      (window as VoiceWindow).SpeechRecognition ||
      (window as VoiceWindow).webkitSpeechRecognition
    );
  useEffect(
    () => () => {
      ref.current?.abort();
    },
    [],
  );
  const stop = useCallback(() => {
    ref.current?.stop();
    setListening(false);
  }, []);
  const toggle = useCallback(() => {
    if (ref.current && listening) {
      stop();
      return;
    }
    const Constructor =
      (window as VoiceWindow).SpeechRecognition ??
      (window as VoiceWindow).webkitSpeechRecognition;
    if (!Constructor) {
      callbacks.current.onError(
        "Voice input is not supported here. Open Orbit in Chrome or Edge, or type your message.",
      );
      return;
    }
    const recognition = new Constructor();
    ref.current = recognition;
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (e) => {
      let text = "";
      for (let i = e.resultIndex; i < e.results.length; i++)
        if (e.results[i].isFinal) text += e.results[i][0].transcript;
      if (text) callbacks.current.onTranscript(text);
    };
    recognition.onerror = (e) => {
      setListening(false);
      callbacks.current.onError(
        e.error === "not-allowed"
          ? "Microphone permission was denied. Allow microphone access in your browser settings and try again."
          : e.error === "no-speech"
            ? "No speech detected. Try the microphone again."
            : `Voice input stopped (${e.error}). You can still type your message.`,
      );
    };
    recognition.onend = () => {
      setListening(false);
      ref.current = null;
    };
    try {
      recognition.start();
      setListening(true);
    } catch {
      callbacks.current.onError(
        "Could not start the microphone. Please try again.",
      );
    }
  }, [listening, stop]);
  return { supported, listening, toggle, stop };
}
