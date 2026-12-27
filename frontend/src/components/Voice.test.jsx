// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import Assistant from "./Assistant";
import { useSpeechRecognition, voiceSupported } from "../services/useSpeechRecognition";

// A fake recogniser that tests drive by hand. Real browsers fire the same events.
let instances = [];
class FakeRecognition {
  constructor() { this.handlers = {}; this.started = 0; this.stopped = 0; this.aborted = 0; instances.push(this); }
  start() { if (this.throwOnStart) throw new Error("busy"); this.started++; }
  stop() { this.stopped++; }
  abort() { this.aborted++; }
  fire(name, event = {}) { this.handlers[name]?.(event); }
  set onresult(fn) { this.handlers.result = fn; }
  set onerror(fn) { this.handlers.error = fn; }
  set onend(fn) { this.handlers.end = fn; }
  set onstart(fn) { this.handlers.start = fn; }
  set onaudiostart(fn) { this.handlers.audiostart = fn; }
  set onspeechend(fn) { this.handlers.speechend = fn; }
}
const current = () => instances.at(-1);
const results = list => ({ results: list.map(([text, isFinal]) => Object.assign([{ transcript: text }], { isFinal })) });
const respond = data => ({ ok: true, status: 200, json: async () => ({ success: true, ...data }) });
const micButton = () => screen.getByRole("button", { name: /voice input/i });

beforeEach(() => {
  instances = [];
  window.SpeechRecognition = FakeRecognition;
  window.isSecureContext = true;
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  cleanup();
  delete window.SpeechRecognition;
  delete window.webkitSpeechRecognition;
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

test("reports unsupported browsers and keeps manual typing available", () => {
  delete window.SpeechRecognition;
  expect(voiceSupported()).toBe(false);
  render(<Assistant />);
  expect(screen.getByRole("button", { name: "Voice input unavailable" }).disabled).toBe(true);
  expect(screen.getByText(/Voice input isn’t available in this browser/)).toBeTruthy();
  expect(screen.getByLabelText("Your procurement request")).toBeTruthy();
});

test("starts and stops listening with the language the buyer selected", () => {
  render(<Assistant />);
  fireEvent.change(screen.getByLabelText("Voice language"), { target: { value: "english" } });
  fireEvent.click(micButton());
  expect(current().lang).toBe("en-IN");
  expect(current().started).toBe(1);
  expect(screen.getByRole("button", { name: "Stop voice input" }).getAttribute("aria-pressed")).toBe("true");
  act(() => current().fire("audiostart"));
  expect(screen.getByText(/Listening… speak now/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Stop voice input" }));
  expect(current().stopped).toBe(1);
});

test("pressing Enter while listening does not submit a previous draft", () => {
  render(<Assistant />);
  const box = screen.getByLabelText("Your procurement request");
  fireEvent.change(box, { target: { value: "Previous draft" } });
  fireEvent.click(micButton());
  fireEvent.keyDown(box, { key: "Enter" });
  expect(fetch).not.toHaveBeenCalled();
  expect(current().aborted).toBe(0);
});

test("a Hindi transcript fills the editable box and is never sent automatically", async () => {
  render(<Assistant />);
  fireEvent.click(micButton());
  expect(current().lang).toBe("hi-IN");
  act(() => current().fire("result", results([["मुझे पटना में सौ क्विंटल प्याज चाहिए", true]])));
  act(() => current().fire("end"));
  const box = screen.getByLabelText("Your procurement request");
  expect(box.value).toBe("मुझे पटना में सौ क्विंटल प्याज चाहिए");
  expect(fetch).not.toHaveBeenCalled();
  expect(screen.getByText(/Check the transcript, edit if needed/)).toBeTruthy();
});

test("Hinglish transcript can be corrected before the buyer sends it", async () => {
  fetch.mockResolvedValueOnce(respond({ mode: "local", fields: { commodity: "Potato", amount: 200, unit: "quintal", destination: "Gaya" },
    missing: [], valid: true, warnings: [], planning: { kg: 20000, destination: "Gaya", stock: 0, plans: [], reason: "No eligible stock." } }));
  render(<Assistant />);
  fireEvent.click(micButton());
  act(() => current().fire("result", results([["mujhe 200 quintal aloo gaya main chahiye", true]])));
  act(() => current().fire("end"));
  const box = screen.getByLabelText("Your procurement request");
  fireEvent.change(box, { target: { value: "Mujhe 200 quintal aloo Gaya mein chahiye." } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await screen.findByText("No eligible stock.");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ question: "Mujhe 200 quintal aloo Gaya mein chahiye." });
  expect(screen.getAllByText("Mujhe 200 quintal aloo Gaya mein chahiye.")).toHaveLength(1);
});

test("interim and final results never repeat text in the transcript", () => {
  const { result } = renderHook(() => useSpeechRecognition({ onTranscript: vi.fn() }));
  act(() => result.current.start("en-IN"));
  act(() => current().fire("result", results([["find fifty", false]])));
  expect(result.current.heard).toBe("find fifty");
  act(() => current().fire("result", results([["find fifty tonnes of maize", true], ["for", false]])));
  expect(result.current.heard).toBe("find fifty tonnes of maize for");
  act(() => current().fire("result", results([["find fifty tonnes of maize", true], ["for darbhanga", false]])));
  expect(result.current.heard).toBe("find fifty tonnes of maize for darbhanga");
});

test("rapid repeated clicks never create overlapping recogniser sessions", () => {
  render(<Assistant />);
  fireEvent.click(micButton()); // starts
  fireEvent.click(micButton()); // stops
  fireEvent.click(micButton()); // ignored while the session is finishing
  expect(instances).toHaveLength(1);
  expect(instances[0].started).toBe(1);
  expect(instances[0].stopped).toBe(1);
  expect(micButton().disabled).toBe(true);
  act(() => instances[0].fire("end"));
  fireEvent.click(micButton());
  expect(instances).toHaveLength(2);
  expect(instances[1].started).toBe(1);
});

test.each([
  ["not-allowed", /Microphone permission was denied/],
  ["audio-capture", /No working microphone/],
  ["no-speech", /No speech was detected/],
  ["network", /speech service couldn’t be reached/],
  ["language-not-supported", /can’t recognise that language/]
])("%s error explains what to do", (code, message) => {
  render(<Assistant />);
  fireEvent.click(micButton());
  act(() => current().fire("error", { error: code }));
  act(() => current().fire("end"));
  expect((screen.getByRole("alert")).textContent).toMatch(message);
  expect(screen.getByLabelText("Your procurement request").value).toBe("");
});

test("a recogniser that cannot start reports the microphone problem", () => {
  window.SpeechRecognition = class extends FakeRecognition { start() { throw new Error("busy"); } };
  render(<Assistant />);
  fireEvent.click(micButton());
  expect(screen.getByRole("alert").textContent).toMatch(/microphone couldn’t be started/);
});

test("a timeout with no speech says so instead of sending anything", () => {
  vi.useFakeTimers();
  try {
    const { result } = renderHook(() => useSpeechRecognition({ onTranscript: vi.fn(), timeoutMs: 1000 }));
    act(() => result.current.start("hi-IN"));
    act(() => vi.advanceTimersByTime(1000));
    expect(current().stopped).toBe(1);
    act(() => current().fire("end"));
    expect(result.current.error).toMatch(/timed out before any speech/);
    expect(result.current.status).toBe("idle");
  } finally {
    vi.useRealTimers();
  }
});

test("leaving the chat aborts a live recogniser and does not leak transcripts", () => {
  const onTranscript = vi.fn();
  const { result, unmount } = renderHook(() => useSpeechRecognition({ onTranscript }));
  act(() => result.current.start("hi-IN"));
  act(() => current().fire("result", results([["मुझे चावल चाहिए", true]])));
  unmount();
  expect(current().aborted).toBe(1);
  act(() => current().fire("end"));
  expect(onTranscript).not.toHaveBeenCalled();
});

test("cancel discards the transcript; Clear transcript empties the box", () => {
  render(<Assistant />);
  fireEvent.click(micButton());
  act(() => current().fire("result", results([["gehu", true]])));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByLabelText("Your procurement request").value).toBe("");
  fireEvent.change(screen.getByLabelText("Your procurement request"), { target: { value: "gehu" } });
  fireEvent.click(screen.getByRole("button", { name: "Clear transcript" }));
  expect(screen.getByLabelText("Your procurement request").value).toBe("");
});

test("a voice transcript submitted through the existing chat appears once and calls the same API", async () => {
  fetch.mockResolvedValueOnce(respond({ mode: "local", fields: { commodity: "Maize", amount: 50, unit: "tonne", destination: "Darbhanga" },
    missing: [], valid: true, warnings: [], planning: { kg: 50000, destination: "Darbhanga", stock: 0, plans: [], reason: "No eligible stock." } }));
  render(<Assistant />);
  fireEvent.click(micButton());
  act(() => current().fire("result", results([["Find fifty tonnes of maize for Darbhanga", true]])));
  act(() => current().fire("end"));
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await screen.findByText("No eligible stock.");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toMatch(/insights\/assistant$/);
  expect(screen.getAllByText("Find fifty tonnes of maize for Darbhanga")).toHaveLength(1);
});

test("the voice button is disabled while a procurement request is being processed", async () => {
  let resolveRequest;
  fetch.mockImplementationOnce(() => new Promise(resolve => { resolveRequest = resolve; }));
  render(<Assistant />);
  fireEvent.change(screen.getByLabelText("Your procurement request"), { target: { value: "aloo" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(micButton().disabled).toBe(true);
  resolveRequest(respond({ mode: "local", fields: {}, missing: ["commodity"], warnings: [] }));
  await waitFor(() => expect(micButton().disabled).toBe(false));
});
