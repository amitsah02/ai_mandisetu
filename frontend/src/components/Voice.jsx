import { useEffect, useRef, useState } from "react";

export default function Voice({ onText }) {
  const [language, setLanguage] = useState("hi-IN");
  const [message, setMessage] = useState("");
  const active = useRef(null);
  useEffect(() => () => active.current?.abort(), []);
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return <p>Voice input is unavailable in this browser. Type your details below.</p>;

  function listen() {
    active.current?.abort();
    const recognition = new Recognition();
    active.current = recognition;
    recognition.lang = language;
    recognition.onresult = event => {
      onText(event.results[0][0].transcript);
      setMessage("Check the transcript before continuing.");
    };
    recognition.onerror = () => setMessage("Couldn’t hear you. Try again or type below.");
    recognition.onend = () => setMessage(previous => previous === "Listening…" ? "" : previous);
    try {
      recognition.start();
      setMessage("Listening…");
    } catch {
      setMessage("Microphone unavailable. Type below.");
    }
  }
  return <>
    <label>Voice input<select value={language} onChange={e => setLanguage(e.target.value)}>
      <option value="hi-IN">हिन्दी</option><option value="en-IN">English</option>
    </select></label>
    <button className="secondary" type="button" onClick={listen}>Speak</button>
    <p role="status">{message}</p>
  </>;
}
