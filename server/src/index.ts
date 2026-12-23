import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import path from "path";

const balls: any[] = []; // later database-ku maathuvom
const batters = ["Rohit","Gill","Kohli","Surya","Pant","Hardik","Jadeja","Axar","Kuldeep","Bumrah","Siraj"];
const bowlers = ["Starc","Cummins","Hazlewood","Zampa","Maxwell"];

let seq = 0, matchNo = 1, innings = 1;
let runs = 0, wickets = 0, legal = 0;
let striker = 0, other = 1, next = 2;

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "../../client/dist")));
const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

function bowl() {
  const outcomes = ["0","0","0","1","1","1","1","2","2","3","4","4","6","W","WD"];
  const o = outcomes[Math.floor(Math.random() * outcomes.length)];
  const wide = o === "WD", wicket = o === "W";
  const batRuns = wide || wicket ? 0 : Number(o);
  const over = Math.floor(legal / 6), ballInOver = (legal % 6) + 1;
  const batter = batters[striker];
  const bowler = bowlers[over % bowlers.length];

  runs += batRuns + (wide ? 1 : 0);
  if (!wide) legal++;
  if (wicket) { wickets++; if (wickets < 10) striker = next++; }
  if (batRuns % 2 === 1) [striker, other] = [other, striker];
  if (!wide && legal % 6 === 0) [striker, other] = [other, striker];

  const ball = {
    type: "ball", seq: ++seq, matchId: "demo", matchNo, innings,
    over, ball: ballInOver, batter, bowler,
    batRuns, extras: wide ? 1 : 0, wicket,
    score: { runs, wickets, overs: `${Math.floor(legal / 6)}.${legal % 6}`,
             runRate: legal ? +(runs * 6 / legal).toFixed(2) : 0 },
  };
  balls.push(ball);

  const msg = JSON.stringify(ball);
  for (const c of wss.clients) if (c.readyState === WebSocket.OPEN) c.send(msg);

  if (legal === 120 || wickets === 10) {
    if (innings === 2) matchNo++;
    innings = innings === 1 ? 2 : 1;
    runs = wickets = legal = 0;
    striker = 0; other = 1; next = 2;
  }
}

const after = (since: number) => balls.filter(b => b.seq > since);

app.get("/api/health", (_req, res) => { res.json({ status: "ok" }); });
app.get("/api/matches/:id/balls", (req, res) => {
  if (req.params.id !== "demo") { res.status(404).json({ error: "Not found" }); return; }
  res.json({ balls: after(Number(req.query.since) || 0) });
});

wss.on("connection", (ws, req) => {
  const q = new URL(req.url!, "http://localhost").searchParams;
  if (q.get("matchId") !== "demo") return ws.close();
  for (const b of after(Number(q.get("since")) || 0)) ws.send(JSON.stringify(b));
});

setInterval(bowl, 2500);
server.listen(Number(process.env.PORT) || 3000);