import { useCallback, useEffect, useRef, useState } from 'react';

/** Browser voices want a region for Indian languages; Hinglish is read by the English (India) voice. */
const SPEECH_LANGS: Record<string, string> = {
  en: 'en-IN',
  hinglish: 'en-IN',
  hi: 'hi-IN',
  bn: 'bn-IN',
  gu: 'gu-IN',
  mr: 'mr-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  pa: 'pa-IN',
  ur: 'ur-IN',
};

export interface Speaker {
  supported: boolean;
  speaking: boolean;
  toggle: (text: string, lang: string) => void;
  stop: () => void;
}

/** "Listen": the browser's own text-to-speech, on the device. Nothing is sent to Verba. */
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
      utterance.lang = SPEECH_LANGS[lang] ?? lang;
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

  useEffect(() => stop, [stop]);
  return { supported, speaking, toggle, stop };
}
