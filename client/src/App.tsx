import { useEffect, useState } from "react";

export default function App() {
  const [balls, setBalls] = useState<any[]>([]);
  const [online, setOnline] = useState(false);

  useEffect(() => {
    let ws: WebSocket;
    let lastSeq = 0;
    let stopped = false;

    function connect() {
      const protocol = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${protocol}://${location.host}/ws?matchId=demo&since=${lastSeq}`);
      ws.onopen = () => setOnline(true);
      ws.onmessage = (e) => {
        const ball = JSON.parse(e.data);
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
      <p role="status">{online ? "🟢 Live" : "🔴 Reconnecting..."}</p>

      {!latest ? <p>Loading match...</p> : (
        <>
          <h2>{latest.score.runs}/{latest.score.wickets} ({latest.score.overs})</h2>
          <p>Innings {latest.innings} · Run rate {latest.score.runRate}</p>
          <ul style={{ listStyle: "none", padding: 0 }}>
            {balls.map((b) => (
              <li key={b.seq}>
                {b.over}.{b.ball} {b.bowler} to {b.batter}:{" "}
                <b>{b.wicket ? "WICKET" : b.extras ? "Wide" : `${b.batRuns} run(s)`}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}