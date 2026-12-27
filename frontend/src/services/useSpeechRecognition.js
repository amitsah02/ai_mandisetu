import { useCallback, useEffect, useRef, useState } from "react";

const errors = {
  "not-allowed": "Microphone permission was denied. Allow microphone access in your browser’s site settings, or type your request.",
  "service-not-allowed": "Microphone permission was denied. Allow microphone access in your browser’s site settings, or type your request.",
  "audio-capture": "No working microphone was found, or another app is using it. Check your microphone or type your request.",
  "no-speech": "No speech was detected. Check your microphone and try again, or type your request.",
  "network": "The browser’s speech service couldn’t be reached. Check your internet connection or type your request.",
  "language-not-supported": "This browser can’t recognise that language. Choose another voice language or type your request."
};
const generic = "Voice input failed. Try again or type your request.";

// Hinglish has no recogniser of its own: it uses the English (India) engine, which may spell Hindi words approximately.
export const voiceLanguages = {
  hindi: { label: "हिन्दी (Hindi)", code: "hi-IN" },
  english: { label: "English (India)", code: "en-IN" },
  hinglish: { label: "Hinglish (best effort)", code: "en-IN" }
};

const recognitionClass = () => typeof window === "undefined" ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null;
// Browsers allow speech recognition only on secure origins (https or localhost).
export const voiceSupported = () => Boolean(recognitionClass()) && window.isSecureContext !== false;

// Browser speech recognition for one utterance at a time. Audio is never recorded or sent by MandiSetu;
// the browser may use its own speech service. The transcript is returned once, when recognition ends.
export function useSpeechRecognition({ onTranscript, timeoutMs = 20000 }) {
  const [status, setStatus] = useState("idle"); // idle | starting | listening | processing
  const [heard, setHeard] = useState("");
  const [error, setError] = useState("");
  const session = useRef(null);
  const latest = useRef(onTranscript);
  useEffect(() => { latest.current = onTranscript; });

  const finish = useCallback((current, { discard = false } = {}) => {
    if (session.current !== current) return;
    session.current = null;
    clearTimeout(current.timer);
    clearTimeout(current.fallback);
    setStatus("idle");
    setHeard("");
    if (discard || current.cancelled) return;
    const text = current.final || current.interim;
    if (current.error) setError(current.error);
    else if (text) latest.current?.(text);
    else setError(current.timedOut ? "Voice input timed out before any speech was recognised. Try again or type your request." : errors["no-speech"]);
  }, []);

  const start = useCallback(language => {
    const Recognition = recognitionClass();
    // A second click while a session exists is ignored, so rapid clicks cannot create duplicates.
    if (!Recognition || session.current) return;
    const recognition = new Recognition();
    const current = { recognition, final: "", interim: "", error: "", timedOut: false, cancelled: false };
    session.current = current;
    const live = () => session.current === current;
    setError("");
    setHeard("");
    setStatus("starting");
    recognition.lang = language;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onaudiostart = () => live() && setStatus("listening");
    recognition.onstart = () => live() && setStatus(value => value === "starting" ? "listening" : value);
    recognition.onspeechend = () => live() && setStatus("processing");
    // Rebuild the whole transcript from the result list each time, so interim and final results never repeat.
    recognition.onresult = event => {
      if (!live()) return;
      const finalParts = [], interimParts = [];
      for (let index = 0; index < event.results.length; index++) {
        const result = event.results[index];
        const transcript = result[0]?.transcript || "";
        (result.isFinal ? finalParts : interimParts).push(transcript);
      }
      current.final = finalParts.join(" ").replace(/\s+/g, " ").trim();
      current.interim = interimParts.join(" ").replace(/\s+/g, " ").trim();
      setHeard([current.final, current.interim].filter(Boolean).join(" "));
    };
    recognition.onerror = event => {
      if (!live() || event.error === "aborted") return;
      current.error = errors[event.error] || generic;
    };
    recognition.onend = () => finish(current);
    current.timer = setTimeout(() => {
      if (!live()) return;
      current.timedOut = true;
      try { recognition.stop(); } catch { finish(current); }
      current.fallback = setTimeout(() => finish(current), 4000);
    }, timeoutMs);
    try {
      recognition.start();
    } catch {
      current.error = "The microphone couldn’t be started. Close other apps using it, or type your request.";
      finish(current);
    }
  }, [finish, timeoutMs]);

  const stop = useCallback(() => {
    const current = session.current;
    if (!current) return;
    setStatus("processing");
    try { current.recognition.stop(); } catch { finish(current); }
    // Some browsers never fire "end" after stop; finish with what was heard.
    clearTimeout(current.fallback);
    current.fallback = setTimeout(() => finish(current), 4000);
  }, [finish]);

  const cancel = useCallback(() => {
    const current = session.current;
    if (!current) return;
    current.cancelled = true;
    try { current.recognition.abort(); } catch { /* already stopped */ }
    finish(current, { discard: true });
  }, [finish]);

  // Leaving the chat (or signing out) unmounts this hook and stops the microphone.
  useEffect(() => () => {
    const current = session.current;
    session.current = null;
    if (!current) return;
    clearTimeout(current.timer);
    clearTimeout(current.fallback);
    try { current.recognition.abort(); } catch { /* already stopped */ }
  }, []);

  return { status, heard, error, start, stop, cancel, clearError: () => setError("") };
}
