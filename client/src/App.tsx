import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Predict from "./Predict";
import type { Row } from "./Predict";
import Chat from "./Chat";
import type { Message } from "./Chat";
import Ask from "./Ask";

type Session = { token: string; user: { name: string; role: string } };

function loadSession(): Session | null {
  try { return JSON.parse(localStorage.getItem("session") || "null"); } catch { return null; }
}

function Account() {
  const [session, setSession] = useState<Session | null>(loadSession);
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/auth/${signup ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.get("name"), email: form.get("email"), password: form.get("password") }),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error);
      localStorage.setItem("session", JSON.stringify(data));
      setSession(data);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (session) {
    return (
      <p>
        Hi {session.user.name} ({session.user.role}){" "}
        <button onClick={() => { localStorage.removeItem("session"); setSession(null); }}>Log out</button>
      </p>
    );
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 8, marginBottom: 16 }}>
      {signup && <label>Name <input name="name" required autoComplete="name" /></label>}
      <label>Email <input name="email" type="email" required autoComplete="email" /></label>
      <label>Password <input name="password" type="password" required minLength={6}
        autoComplete={signup ? "new-password" : "current-password"} /></label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>{busy ? "Please wait..." : signup ? "Sign up" : "Log in"}</button>
      <button type="button" onClick={() => { setSignup(!signup); setError(""); }}>
        {signup ? "I already have an account" : "Create an account"}
      </button>
    </form>
  );
}

export default function App() {
  const [balls, setBalls] = useState<any[]>([]);
  const [online, setOnline] = useState(false);
  const [board, setBoard] = useState<Row[]>([]);
  const [chat, setChat] = useState<Message[]>([]);

  useEffect(() => {
    let ws: WebSocket;
    let lastSeq = 0;
    let stopped = false;

    function connect() {
      const protocol = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${protocol}://${location.host}/ws?matchId=demo&since=${lastSeq}`);
      ws.onopen = () => {
        setOnline(true);
        fetch("/api/matches/demo/chat")
          .then((r) => r.json()).then((d) => setChat(d.messages)).catch(() => {});
        fetch("/api/matches/demo/leaderboard")
          .then((r) => r.json()).then((d) => setBoard(d.leaderboard)).catch(() => {});
      };
      ws.onmessage = (e) => {
        const ball = JSON.parse(e.data);
        if (ball.type === "leaderboard") return setBoard(ball.leaderboard);
        if (ball.type === "chat") return setChat((old) => [...old.filter((m) => m.id !== ball.id), ball].slice(-30));
        if (ball.type === "commentary") {
          return setBalls((old) => old.map((b) => {
            const line = ball.lines.find((l: any) => l.seq === b.seq);
            return line ? { ...b, commentary: line.text, ai: true } : b;
          }));
        }
        if (ball.type !== "ball" || ball.seq <= lastSeq) return;
        lastSeq = ball.seq;
        setBalls((old) => [ball, ...old].slice(0, 30));
      };
      ws.onclose = () => {
        setOnline(false);
        if (!stopped) setTimeout(connect, 1000);
      };
    }

    connect();
    return () => { stopped = true; ws.close(); };
  }, []);

  const latest = balls[0];

  return (
    <main style={{ maxWidth: 480, margin: "0 auto", padding: 16 }}>
      <h1>Krikbuzz Live</h1>
      <Account />
      <p role="status">{online ? "🟢 Live" : "🔴 Reconnecting..."}</p>

      {!latest ? <p>Loading match...</p> : (
        <>
          <h2>{latest.score.runs}/{latest.score.wickets} ({latest.score.overs})</h2>
          <p>{latest.innings === 1 ? "India" : "Australia"} batting · Run rate {latest.score.runRate}</p>
          <Predict next={latest.next} board={board} />
          <Ask />
          <Chat messages={chat} />
          <ul style={{ listStyle: "none", padding: 0 }}>
            {balls.map((b) => (
              <li key={b.seq}>
                {b.over}.{b.ball} {b.bowler} to {b.batter}:{" "}
                <b>{b.wicket ? "WICKET" : b.extras ? "Wide" : `${b.batRuns} run(s)`}</b>
                <div>{b.commentary} {b.ai && <small>· AI</small>}</div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
