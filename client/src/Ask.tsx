import { useState } from "react";
import type { FormEvent } from "react";

export default function Ask() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(e: FormEvent) {
    e.preventDefault();
    let token = "";
    try { token = JSON.parse(localStorage.getItem("session") || "null")?.token ?? ""; } catch { token = ""; }
    if (!token) return setAnswer("Log in to ask a question");
    setBusy(true);
    setAnswer("");
    try {
      const res = await fetch("/api/matches/demo/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      setAnswer(res.ok ? data.answer : data.error);
    } catch {
      setAnswer("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Ask the match">
      <h3>Ask the match</h3>
      <form onSubmit={ask} style={{ display: "flex", gap: 8 }}>
        <input aria-label="Your question" placeholder="Who is the top scorer?" value={question}
          onChange={(e) => setQuestion(e.target.value)} maxLength={200} required style={{ flex: 1, padding: 8 }} />
        <button disabled={busy}>{busy ? "Thinking..." : "Ask"}</button>
      </form>
      <p role="status">{answer}</p>
    </section>
  );
}
