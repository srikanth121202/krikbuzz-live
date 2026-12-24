import { useState } from "react";

export type Row = { id: number; name: string; points: number };
type Next = { innings: number; over: number };

export default function Predict({ next, board }: { next?: Next; board: Row[] }) {
  const [message, setMessage] = useState("");

  async function pick(bucket: string) {
    if (!next) return;
    const label = `Over ${next.over + 1}`;
    let token = "";
    try { token = JSON.parse(localStorage.getItem("session") || "null")?.token ?? ""; } catch { token = ""; }
    if (!token) return setMessage("Log in to predict");
    try {
      const res = await fetch("/api/matches/demo/predictions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ innings: next.innings, over: next.over, bucket }),
      });
      setMessage(res.ok ? `${label}: ${bucket} saved` : `${label}: ${(await res.json()).error}`);
    } catch {
      setMessage("Could not reach the server. Try again.");
    }
  }

  return (
    <section aria-label="Predictions">
      {next && (
        <>
          <h3>Runs in over {next.over + 1} (innings {next.innings})?</h3>
          {["0-5", "6-10", "11+"].map((b) => (
            <button key={b} onClick={() => pick(b)} style={{ marginRight: 8, padding: "10px 16px" }}>{b}</button>
          ))}
        </>
      )}
      <p role="status">{message}</p>
      <h3>Leaderboard</h3>
      {board.length === 0 ? <p>No predictions yet. Be the first!</p> : (
        <ol>{board.map((r) => <li key={r.id}>{r.name}: {r.points}</li>)}</ol>
      )}
    </section>
  );
}
