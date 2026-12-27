import { useEffect, useState } from "react";
import { api, explain } from "../services/api";


export function Form({ fields = {}, initial = {}, label, submit, children }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function send(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    for (const key of Object.keys(values)) {
      const type = form.elements.namedItem(key)?.type;
      if (values[key] === "") delete values[key];
      else if (type === "number") values[key] = Number(values[key]);
      else if (type === "datetime-local") values[key] = new Date(values[key]).toISOString();
      else if (type === "checkbox") values[key] = true;
    }
    setBusy(true);
    setError("");
    setDone(false);
    try {
      await submit(values);
      setDone(true);
    } catch (err) {
      setError(err.detail || explain(err));
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={send} className="market-form" onChange={() => setDone(false)}>
    <fieldset disabled={busy}>
      {Object.entries(fields).map(([name, field]) => {
        const [title, type = "text", optional = false] = Array.isArray(field) ? field : [field];
        return <label key={name}>{title}
          {Array.isArray(type) ? <select name={name} defaultValue={initial?.[name]} required={!optional}>
            {type.map(option => <option key={option}>{option}</option>)}
          </select> : <input type={type} name={name} defaultValue={initial?.[name]}
            required={!optional} maxLength={type === "url" ? 1200 : 150}
            min={type === "number" ? 0 : undefined} step={type === "number" ? "any" : undefined} />}
        </label>;
      })}
      {children}
      {error && <p role="alert" className="error">{error}</p>}
      <button type="submit">{busy ? "Please wait…" : label}</button>
      {done && <small role="status">Done</small>}
    </fieldset>
  </form>;
}

export function Resource({ path, updates, children }) {
  const [version, refresh] = useState(0);
  const [state, setState] = useState({});
  useEffect(() => {
    let active = true;
    api(path).then(data => {
      if (active) setState({ data, path });
    }).catch(error => {
      if (active) setState({ error, path });
    });
    return () => { active = false; };
  }, [path, version, updates]);
  if (state.path !== path) return <p role="status">Loading…</p>;
  if (state.error) return <p role="alert" className="error">
    {state.error.detail || explain(state.error)}
    <button className="text" onClick={() => refresh(v => v + 1)}>Retry</button>
  </p>;
  async function mutate(url, body, method) {
    const result = await api(url, body, undefined, method);
    refresh(v => v + 1);
    return result;
  }
  return children(state.data, mutate);
}
