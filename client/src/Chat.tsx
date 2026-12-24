import { useState } from "react";
import type { FormEvent } from "react";

export type Message = { id: number; name: string; text: string };

export default function Chat({ messages }: { messages: Message[] }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(e: FormEvent) {
    e.preventDefault();
    let token = "";
    try { token = JSON.parse(localStorage.getItem("session") || "null")?.token ?? ""; } catch { token = ""; }
    if (!token) return setError("Log in to chat");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/matches/demo/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text }),
      });
      if (res.ok) setText("");
      else setError((await res.json()).error);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Fan chat">
      <h3>Fan chat</h3>
      <form onSubmit={send} style={{ display: "flex", gap: 8 }}>
        <input aria-label="Chat message" value={text} onChange={(e) => setText(e.target.value)}
          maxLength={200} required style={{ flex: 1, padding: 8 }} />
        <button disabled={busy}>{busy ? "Sending..." : "Send"}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <ul role="log" style={{ listStyle: "none", padding: 0, maxHeight: 180, overflowY: "auto" }}>
        {messages.length === 0 && <li>No messages yet. Say hi!</li>}
        {[...messages].reverse().map((m) => <li key={m.id}><b>{m.name}:</b> {m.text}</li>)}
      </ul>
    </section>
  );
}
