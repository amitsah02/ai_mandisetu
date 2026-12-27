import { Mic, Square, X } from "lucide-react";
import { voiceLanguages } from "../services/useSpeechRecognition";

const statusText = {
  starting: "Waiting for the microphone. Allow access if your browser asks.",
  listening: "Listening… speak now, then press stop.",
  processing: "Processing what you said…"
};

export function MicButton({ voice, supported, disabled, onStart }) {
  const active = voice.status === "starting" || voice.status === "listening";
  const label = !supported ? "Voice input unavailable" : active ? "Stop voice input" : "Start voice input";
  return <button type="button" className={`assistant-mic${active ? " is-listening" : ""}`} aria-label={label} title={label}
    aria-pressed={supported ? active : undefined} aria-describedby="assistant-voice-note"
    disabled={!supported || disabled || voice.status === "processing"}
    onClick={() => active ? voice.stop() : onStart()}>
    {active ? <Square size={17} /> : <Mic size={19} />}
  </button>;
}

export function VoicePanel({ voice, supported, language, onLanguage, note, canClear, onClear }) {
  const busy = voice.status !== "idle";
  return <div className="assistant-voice" id="assistant-voice-note">
    <div className="assistant-voice-row">
      <label htmlFor="assistant-voice-language">Voice language</label>
      <select id="assistant-voice-language" value={language} disabled={busy || !supported} onChange={event => onLanguage(event.target.value)}>
        {Object.entries(voiceLanguages).map(([key, option]) => <option key={key} value={key}>{option.label}</option>)}
      </select>
      {busy && <button type="button" className="link-button" onClick={voice.cancel}><X size={14} /> Cancel</button>}
      {canClear && !busy && <button type="button" className="link-button" onClick={onClear}>Clear transcript</button>}
    </div>
    {!supported && <p role="note" className="assistant-voice-warning">Voice input isn’t available in this browser or on this connection. It works in recent Chrome and Edge over https or localhost. You can still type your request.</p>}
    <p role="status" className="assistant-voice-status">{statusText[voice.status] || note}</p>
    {busy && <p className="assistant-voice-preview" aria-hidden="true">{voice.heard ? <>Hearing: <em>{voice.heard}</em></> : "Hearing nothing yet…"}</p>}
    {voice.error && <p role="alert" className="assistant-voice-error">{voice.error}</p>}
    <p className="assistant-voice-privacy">Voice input uses your browser’s speech service, which may send audio to its provider and needs an internet connection. MandiSetu doesn’t record or save audio. Hinglish recognition is best effort, so check the text before sending.</p>
  </div>;
}
