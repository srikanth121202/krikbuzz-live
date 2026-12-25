// 50 fans on the live link: does everyone get every ball, and does replay work?
import WebSocket from "ws";

const BASE = process.env.BASE_URL || "https://krikbuzz-live-kbh0.onrender.com";
const URL = BASE.replace("http", "ws") + "/ws?matchId=demo";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function open(onBall: (seq: number) => void, since?: number) {
  return new Promise<WebSocket>((resolve, reject) => {
    const ws = new WebSocket(since ? `${URL}&since=${since}` : URL);
    ws.on("message", (raw) => { const m = JSON.parse(String(raw)); if (m.type === "ball") onBall(m.seq); });
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
  });
}

async function main() {
  const times: Record<number, number[]> = {};
  const clients = await Promise.all(Array.from({ length: 50 }, () =>
    open((seq) => (times[seq] ??= []).push(Date.now()))));
  await sleep(3000);
  for (const seq in times) delete times[seq];
  await sleep(30000);
  const balls = Object.values(times).slice(1, -1);
  const complete = balls.filter((t) => t.length === 50).length;
  const spread = Math.max(...balls.map((t) => Math.max(...t) - Math.min(...t)));
  console.log(`Balls delivered to all 50 clients: ${complete}/${balls.length}`);
  console.log(`Slowest gap between first and last client: ${spread} ms`);
  clients.forEach((c) => c.close());

  const before: number[] = [];
  const a = await open((s) => before.push(s));
  await sleep(5000);
  a.close();
  const last = Math.max(...before);
  await sleep(8000);
  const after: number[] = [];
  const b = await open((s) => after.push(s), last);
  await sleep(3000);
  b.close();
  const ok = after.length >= 3 && after.every((s, i) => s === last + 1 + i);
  console.log(`Reconnect replay (no gaps, in order): ${ok ? "PASS" : "FAIL"} (${after.length} balls)`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
