import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import path from "path";
import { Pool } from "pg";
import { initAuth, authRoutes, requireUser } from "./auth";
import { initPredictions, predictionRoutes, openOver, scoreOver, leaderboard } from "./predictions";
import { initChat, chatRoutes } from "./chat";
import { templateLine, queueCommentary, askRoute } from "./ai";

try { process.loadEnvFile(); } catch {} // Render-la .env file irukkaadhu

const db = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
db.on("error", (e) => console.error(e.message));

const TABLE = process.env.RENDER ? "balls" : "balls_dev"; // local test live data-va thodaadhu
const KEEP = 2000; // free database niraiyaama irukka

// innings 1: India bats, innings 2: Australia bats
const teams = [
  { bat: ["Rohit","Gill","Kohli","Surya","Pant","Hardik","Jadeja","Axar","Kuldeep","Bumrah","Siraj"],
    bowl: ["Bumrah","Siraj","Kuldeep","Axar","Hardik"] },
  { bat: ["Head","Warner","Marsh","Smith","Maxwell","Stoinis","Carey","Cummins","Starc","Zampa","Hazlewood"],
    bowl: ["Starc","Cummins","Hazlewood","Zampa","Maxwell"] },
];

let balls: any[] = []; // database-oda memory copy
let state = { seq: 0, matchNo: 1, innings: 1, runs: 0, wickets: 0, legal: 0, striker: 0, other: 1, next: 2 };

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "../../client/dist")));
const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

function broadcast(data: object) {
  const msg = JSON.stringify(data);
  for (const c of wss.clients) if (c.readyState === WebSocket.OPEN) c.send(msg);
}

// AI lines arrive later and replace the instant template line
async function addCommentary(lines: { seq: number; text: string }[]) {
  for (const line of lines) {
    const b = balls.find((x) => x.seq === line.seq);
    if (!b) continue;
    b.commentary = line.text;
    b.ai = true;
    await db.query(`update ${TABLE} set data = $1 where seq = $2`, [b, b.seq]);
  }
  broadcast({ type: "commentary", lines });
}

async function bowl() {
  const s = { ...state }; // save aana apparam dhaan state maarum
  const outcomes = ["0","0","0","1","1","1","1","2","2","3","4","4","6","W","WD"];
  const o = outcomes[Math.floor(Math.random() * outcomes.length)];
  const wide = o === "WD", wicket = o === "W";
  const batRuns = wide || wicket ? 0 : Number(o);
  const over = Math.floor(s.legal / 6), ballInOver = (s.legal % 6) + 1;
  const batter = teams[s.innings - 1].bat[s.striker];
  const bowler = teams[2 - s.innings].bowl[over % 5];

  s.seq++;
  s.runs += batRuns + (wide ? 1 : 0);
  if (!wide) s.legal++;
  if (wicket) { s.wickets++; if (s.wickets < 10) s.striker = s.next++; }
  if (batRuns % 2 === 1) [s.striker, s.other] = [s.other, s.striker];
  if (!wide && s.legal % 6 === 0) [s.striker, s.other] = [s.other, s.striker];

  const ball = {
    type: "ball", seq: s.seq, matchId: "demo", matchNo: s.matchNo, innings: s.innings,
    over, ball: ballInOver, batter, bowler,
    batRuns, extras: wide ? 1 : 0, wicket,
    score: { runs: s.runs, wickets: s.wickets, overs: `${Math.floor(s.legal / 6)}.${s.legal % 6}`,
             runRate: s.legal ? +(s.runs * 6 / s.legal).toFixed(2) : 0 },
  };

  const overDone = (!wide && s.legal % 6 === 0) || s.wickets === 10;

  if (s.legal === 120 || s.wickets === 10) {
    if (s.innings === 2) s.matchNo++;
    s.innings = s.innings === 1 ? 2 : 1;
    s.runs = s.wickets = s.legal = 0;
    s.striker = 0; s.other = 1; s.next = 2;
  }

  Object.assign(ball, { next: openOver(s, ball), commentary: templateLine(ball) }); // predictions-ku open-aa irukkura over

  await db.query(
    `insert into ${TABLE} (seq, data, state) values ($1, $2, $3)
     on conflict (seq) do update set data = excluded.data, state = excluded.state`,
    [s.seq, ball, s]);
  state = s;
  balls = [...balls, ball].slice(-KEEP);

  broadcast(ball);
  queueCommentary(ball, wss.clients.size > 0, addCommentary); // no await: feed never waits

  if (overDone) {
    const runs = balls
      .filter((b) => b.matchNo === ball.matchNo && b.innings === ball.innings && b.over === ball.over)
      .reduce((sum, b) => sum + b.batRuns + b.extras, 0);
    await scoreOver(db, ball, runs);
    broadcast({ type: "leaderboard", leaderboard: await leaderboard(db) });
  }

  await db.query(`delete from ${TABLE} where seq <= $1`, [s.seq - KEEP]);
}

// ore nerathula oru ball mattum: loop-um simulate-um mothaadhu
let queue: Promise<void> = Promise.resolve();
const nextBall = () => (queue = queue.catch(() => {}).then(bowl));

const after = (since: number) => balls.filter(b => b.seq > since);

app.get("/api/health", (_req, res) => { res.json({ status: "ok" }); });
authRoutes(app, db);
predictionRoutes(app, db, () => openOver(state, balls.at(-1)));
chatRoutes(app, db, broadcast);
askRoute(app, db, () => balls);

app.get("/api/matches", (_req, res) => {
  res.json({ matches: [{ id: "demo", name: "India vs Australia", status: "live", score: balls.at(-1)?.score ?? null }] });
});
app.get("/api/matches/:id/balls", (req, res) => {
  if (req.params.id !== "demo") { res.status(404).json({ error: "Not found" }); return; }
  res.json({ balls: after(Number(req.query.since) || 0) });
});
app.post("/api/matches/:id/simulate", requireUser(db, "admin"), async (req, res) => {
  if (req.params.id !== "demo") { res.status(404).json({ error: "Not found" }); return; }
  await nextBall();
  res.json({ ok: true, seq: state.seq });
});

wss.on("connection", (ws, req) => {
  ws.on("error", () => {});
  const q = new URL(req.url!, "http://localhost").searchParams;
  if (q.get("matchId") !== "demo") return ws.close();
  // new fan: last 30 balls. Reconnecting fan (since): every missed ball, in order, before live ones
  const since = q.get("since");
  const replay = since === null ? balls.slice(-30) : after(Number(since) || 0);
  for (const b of replay) ws.send(JSON.stringify(b));
});

async function loop() {
  try { await nextBall(); } catch (e) { console.error((e as Error).message); }
  setTimeout(loop, 2000);
}

async function start() {
  await db.query(`create table if not exists ${TABLE} (seq int primary key, data jsonb not null, state jsonb not null)`);
  await db.query(`alter table ${TABLE} enable row level security`); // Supabase public API-la theriyaama irukka
  await initAuth(db);
  await initPredictions(db);
  await initChat(db);
  const { rows } = await db.query(`select data, state from ${TABLE} order by seq`);
  balls = rows.map((r) => r.data);
  if (rows.length) state = rows[rows.length - 1].state;
  server.listen(Number(process.env.PORT) || 3000);
  loop();
}

start().catch((e) => { console.error(e.message); process.exit(1); });
