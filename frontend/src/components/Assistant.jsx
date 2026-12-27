import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Bot, RotateCcw, Send, Sparkles } from "lucide-react";
import { Form } from "./MarketUI";
import { api, explain } from "../services/api";
import { rupees } from "../services/units";
import { useMarketDay } from "../services/useMarketDay";
import { useSpeechRecognition, voiceLanguages, voiceSupported } from "../services/useSpeechRecognition";
import { MicButton, VoicePanel } from "./VoiceInput";

const prompts = [
  "Mujhe 200 quintal aloo Gaya mein chahiye.",
  "Find 100 quintals of onions for Patna.",
  "मुझे दरभंगा में 50 क्विंटल मक्का चाहिए।",
  "Find the lowest landed cost for 20 tonnes of potatoes."
];
const labels = { commodity: "Commodity", amount: "Quantity", unit: "Unit", destination: "Delivery city or district",
  days: "Maximum delivery days", budget: "Budget (₹)", grade: "Grade (optional)" };
const formFields = {
  commodity: "Commodity", amount: ["Quantity", "number"], unit: ["Unit", ["", "kg", "quintal", "tonne"]],
  destination: "Delivery city or district", days: ["Maximum delivery days", "number", true],
  budget: ["Budget (₹)", "number", true], grade: ["Grade (optional)", "text", true]
};
const fallback = {
  timeout: "The language service timed out", rate_limited: "The language service is busy",
  unconfigured: "The language service is not configured", invalid_response: "The language service returned unclear details",
  unavailable: "The language service is unavailable"
};
const fieldsText = fields => [fields.commodity, fields.amount && `${fields.amount} ${fields.unit || "(unit needed)"}`,
  fields.destination && `to ${fields.destination}`, fields.grade && `Grade ${fields.grade}`].filter(Boolean).join(" · ");
const errorText = error => error.status === 401 ? "Your session expired. Sign in again before sending."
  : error.status === 403 ? "Your account cannot use the procurement assistant."
    : error.status === 429 ? "Too many requests. Please wait a minute before retrying."
      : error.status >= 500 ? "The procurement service is unavailable. Please try again shortly."
        : error.detail || explain(error);

function Recommendation({ result, onPlanner, onSuppliers, onEdit, onCheckout, onDraft }) {
  const today = useMarketDay(result.planning?.today);
  const plan = result.planning?.plans?.[0];
  return <div className="assistant-response">
    <p className="assistant-response-type">{result.mode === "Gemini" ? "Language interpreted with Gemini" : result.mode === "manual" ? "Details you provided" : "Local language interpretation"}</p>
    {result.fallback && <p role="status" className="assistant-callout">{fallback[result.fallback] || "Language interpretation unavailable"}. Review the extracted fields.</p>}
    {!!Object.keys(result.fields || {}).length && <p className="assistant-extracted">{fieldsText(result.fields)}
      {result.fields.budget && ` · Budget ${rupees(result.fields.budget)}`}
      {result.fields.days && ` · Within ${result.fields.days} days`}</p>}
    {(result.warnings || []).map((warning, index) => <p className="assistant-warning" key={index}>{warning}</p>)}
    {!!result.missing?.length && <>
      <p>Please provide {result.missing.map(key => labels[key] || key).join(", ")}. I won’t assume missing details.</p>
      <Form label="Complete request" fields={Object.fromEntries(result.missing.map(key => {
        const field = formFields[key];
        return [key, Array.isArray(field) ? field.slice(0, 2) : field];
      }))}
        submit={values => onEdit({ ...result.fields, ...values }, true)} />
    </>}
    {result.planning && <>
      {plan ? <>
        <div className="assistant-plan-head"><span>LOWEST ESTIMATED LANDED COST</span><strong>{rupees(plan.total)}</strong></div>
        <p>{result.explanation || "This plan uses the supplier lots shown below."}</p>
        <div className="assistant-plan-totals"><span>Goods <strong>{rupees(plan.goods)}</strong></span>
          <span>Estimated freight <strong>{rupees(plan.freight)}</strong></span></div>
        <div className="assistant-suppliers">{plan.lines.map(line => {
          const report = result.planning.references?.[line.productId];
          const current = report?.date === today && !report?.stale && !report?.cached;
          return <article className="assistant-supplier" key={line.productId}>
            <div className="assistant-supplier-head"><div><span className="eyebrow">SUPPLIER LOT</span>
              <h3>{line.supplier}</h3><small>{result.fields?.commodity || "Commodity"} · {line.variety} · Grade {line.grade}</small></div>
              <span className="assistant-location">{line.mandi}</span></div>
            <dl className="assistant-supplier-facts"><div><dt>Allocated</dt><dd>{line.kg.toLocaleString("en-IN")} kg</dd></div>
              <div><dt>Seller asking price</dt><dd>{rupees(line.price)}/{line.unit}</dd></div>
              <div><dt>Goods cost</dt><dd>{rupees(line.goods)}</dd></div>
              <div><dt>Freight estimate</dt><dd>{rupees(line.freight)}</dd></div>
              <div><dt>Landed estimate</dt><dd>{rupees(line.goods + line.freight)}</dd></div></dl>
            {report ? <div className="assistant-reference"><strong>Government mandi reference · {rupees(report.modal)}/quintal</strong>
              <small>{report.market}, {report.district}, {report.state} · <time dateTime={report.date}>{report.date}</time> · {report.source} · {current ? "Reported today" : "Earlier or cached report"}</small>
              <small>Reference only, not a guaranteed seller quotation. Price may differ by variety, grade or date.</small></div>
              : <p className="assistant-reference">No comparable government mandi report for this lot.</p>}
          </article>;
        })}</div>
        {result.planning.plans.length > 1 && <p>{result.planning.plans.length - 1} alternative {result.planning.plans.length === 2 ? "plan" : "plans"} available in Planner.</p>}
        <div className="assistant-actions"><button type="button" className="btn btn-primary" onClick={() => onPlanner(result.fields, result.planning)}>Compare in Planner <ArrowRight size={16} /></button>
          <button type="button" className="btn btn-secondary" onClick={() => onCheckout(result.fields, result.planning)}>Review checkout</button>
          <button type="button" className="btn btn-secondary" onClick={() => onSuppliers(result.fields?.commodity)}>Browse supplier lots</button>
          <button type="button" className="btn btn-ghost" onClick={() => onEdit(result.fields, false)}>Edit requirements</button>
          <button type="button" className="btn btn-ghost" onClick={() => onDraft(result.fields)}>Draft purchase requirement</button></div>
      </> : <><p className="assistant-callout">{result.planning.reason || "No eligible supplier combination was found. Try adjusting quantity, destination or delivery time."}</p>
        <div className="assistant-actions"><button type="button" className="btn btn-secondary" onClick={() => onDraft(result.fields)}>Draft purchase requirement</button>
          <button type="button" className="btn btn-ghost" onClick={() => onEdit(result.fields, false)}>Edit requirements</button></div></>}
      <p className="assistant-disclaimer">Results use current eligible listings and estimated freight. No order is placed here; checkout requires your confirmation.</p>
    </>}
  </div>;
}

export default function Assistant({ draftRequest, openPlanner, openSuppliers, openCheckout, initialMessages = [], onMessages }) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState(initialMessages);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(null);
  const [manual, setManual] = useState(null);
  const [useGemini, setUseGemini] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState("hindi");
  const [voiceNote, setVoiceNote] = useState("");
  const requestId = useRef(Number.parseInt(initialMessages.at(-1)?.id, 10) || 0);
  const controller = useRef(null);
  const supported = useMemo(() => voiceSupported(), []);
  // Transcript fills the editable box only; the buyer still presses Send.
  const voice = useSpeechRecognition({ onTranscript: text => { setQuestion(text); setVoiceNote("Check the transcript, edit if needed, then press Send."); } });
  useEffect(() => { onMessages?.(messages); }, [messages, onMessages]);
  useEffect(() => () => controller.current?.abort(), []);

  function newConversation() {
    requestId.current++;
    controller.current?.abort();
    voice.cancel();
    setVoiceNote("");
    setMessages([]);
    setFailed(null);
    setManual(null);
    setBusy(false);
    setQuestion("");
  }

  async function send(body, text) {
    if (busy || !body) return;
    voice.cancel();
    setVoiceNote("");
    const id = ++requestId.current;
    const nextText = text || fieldsText(body.fields);
    setMessages(history => [...history, { id: `${id}-buyer`, role: "buyer", text: nextText }]);
    setQuestion("");
    setManual(null);
    setFailed(null);
    setBusy(true);
    const active = new AbortController();
    controller.current = active;
    const timeout = setTimeout(() => active.abort(), 20000);
    try {
      const result = await api("insights/assistant", body, undefined, undefined, active.signal);
      if (id === requestId.current) setMessages(history => [...history, { id: `${id}-assistant`, role: "assistant", result }]);
    } catch (error) {
      if (id === requestId.current) setFailed({ body, message: errorText(error) });
    } finally {
      clearTimeout(timeout);
      if (id === requestId.current) { setBusy(false); controller.current = null; }
    }
  }

  const retry = () => {
    if (!failed || busy) return;
    const previous = failed;
    setFailed(null);
    setBusy(true);
    const id = ++requestId.current;
    const active = new AbortController();
    controller.current = active;
    const timeout = setTimeout(() => active.abort(), 20000);
    api("insights/assistant", previous.body, undefined, undefined, active.signal)
      .then(result => { if (id === requestId.current) setMessages(history => [...history, { id: `${id}-assistant`, role: "assistant", result }]); })
      .catch(error => { if (id === requestId.current) setFailed({ body: previous.body, message: errorText(error) }); })
      .finally(() => { clearTimeout(timeout); if (id === requestId.current) { setBusy(false); controller.current = null; } });
  };

  return <section className="assistant-chat" aria-label="AI procurement chat">
    <header className="assistant-chat-header"><div className="assistant-brand"><span><Sparkles size={20} /></span><div><strong>Procurement assistant</strong>
      <small>Grounded in approved supplier listings and the Planner</small></div></div>
      <button type="button" className="btn btn-secondary" onClick={newConversation}><RotateCcw size={15} /> New conversation</button></header>
    <div className="assistant-thread" role="log" aria-label="Conversation" aria-live="polite">
      <div className="assistant-message assistant-message-ai"><div className="assistant-avatar"><Bot size={19} /></div>
        <div className="assistant-bubble"><strong>Tell me what you need to source.</strong>
          <p>Share a commodity, quantity and delivery city in Hindi, English or Hinglish. I’ll check eligible listings and compare estimated landed costs. I won’t place an order.</p></div></div>
      {!messages.length && <div className="assistant-prompts"><span>TRY A REQUEST</span><div>{prompts.map(prompt =>
        <button type="button" className="btn btn-secondary" key={prompt} onClick={() => send({ question: prompt, ...(useGemini && { useGemini: true }) }, prompt)} disabled={busy}>{prompt}</button>)}</div>
        <button type="button" className="link-button" onClick={() => setManual({})}>Enter details manually</button></div>}
      {messages.map(message => message.role === "buyer" ? <div className="assistant-message assistant-message-buyer" key={message.id}>
        <div className="assistant-bubble">{message.text}</div></div> : <div className="assistant-message assistant-message-ai" key={message.id}>
        <div className="assistant-avatar"><Bot size={19} /></div><div className="assistant-bubble">
          <Recommendation result={message.result} onPlanner={openPlanner} onSuppliers={openSuppliers}
            onCheckout={openCheckout} onDraft={draftRequest} onEdit={(fields, complete) => complete ? send({ fields }, "Completed requirements") : setManual(fields)} />
        </div></div>)}
      {busy && <div className="assistant-message assistant-message-ai" role="status"><div className="assistant-avatar"><Bot size={19} /></div>
        <div className="assistant-bubble">Checking eligible suppliers and landed costs…</div></div>}
      {failed && <div role="alert" className="assistant-failure"><p>{failed.message}</p>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={retry}>Retry request</button></div>}
      {manual && <div className="assistant-manual"><h3>Edit procurement requirements</h3>
        <p>Check the fields before comparing. Budget and delivery days are optional.</p>
        <Form key={JSON.stringify(manual)} initial={manual} fields={formFields} label="Compare suppliers"
          submit={fields => send({ fields }, "Updated procurement requirements")} /></div>}
    </div>
    <form className="assistant-composer" onSubmit={event => {
      event.preventDefault();
      if (voice.status !== "idle" || !question.trim()) return;
      send({ question: question.trim(), ...(useGemini && { useGemini: true }) }, question.trim());
    }}>
      <label htmlFor="assistant-question">Your procurement request</label>
      <div className="assistant-compose-row"><textarea id="assistant-question" name="question" maxLength={500} rows={2}
        placeholder="e.g. Mujhe 200 quintal aloo Gaya mein chahiye…" value={question} disabled={busy}
        onChange={event => setQuestion(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form.requestSubmit(); } }} />
        <div className="assistant-compose-actions">
          <MicButton voice={voice} supported={supported} disabled={busy}
            onStart={() => { setVoiceNote(""); voice.start(voiceLanguages[voiceLanguage].code); }} />
          <button type="submit" disabled={busy || !question.trim() || voice.status !== "idle"}><Send size={17} /> Send</button>
        </div></div>
      <VoicePanel voice={voice} supported={supported} language={voiceLanguage} onLanguage={setVoiceLanguage}
        note={voiceNote} canClear={Boolean(question)} onClear={() => { setQuestion(""); setVoiceNote(""); }} />
      <label className="assistant-language"><input type="checkbox" checked={useGemini} onChange={event => setUseGemini(event.target.checked)} />
        Use Gemini for language interpretation if configured (sends this question to Google)</label>
    </form>
  </section>;
}
