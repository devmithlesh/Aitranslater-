import { useCallback, useEffect, useRef, useState } from 'react';
import { toSpeechLang } from './speech';

export interface Speaker {
  /** False when the browser has no text-to-speech. Hide the Listen button then. */
  supported: boolean;
  /** True only while THIS view's text is being read. */
  speaking: boolean;
  /** Reads the text aloud, or stops if this view is already reading. */
  toggle: (text: string, lang: string) => void;
  stop: () => void;
}

/**
 * "Listen" for a result: the browser's own text-to-speech. Runs on the device; no text is sent anywhere.
 * The browser has one voice for the whole page, so starting here stops any other view that was reading.
 * Each view tracks its own utterance, so a late "end" event from a cancelled one never flips the wrong button.
 */
export function useSpeak(): Speaker {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [speaking, setSpeaking] = useState(false);
  const current = useRef<SpeechSynthesisUtterance | null>(null);

  const stop = useCallback(() => {
    if (!supported) return;
    if (current.current) {
      current.current = null;
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, [supported]);

  const toggle = useCallback(
    (text: string, lang: string) => {
      if (!supported || !text.trim()) return;
      if (current.current) {
        stop();
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = toSpeechLang(lang);
      const finished = () => {
        if (current.current !== utterance) return;
        current.current = null;
        setSpeaking(false);
      };
      utterance.onend = finished;
      utterance.onerror = finished;
      current.current = utterance;
      window.speechSynthesis.speak(utterance);
      setSpeaking(true);
    },
    [supported, stop],
  );

  // Never keep talking after the popup closes.
  useEffect(() => stop, [stop]);

  return { supported, speaking, toggle, stop };
}
