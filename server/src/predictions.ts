import type { Express } from "express";
import type { Pool } from "pg";
import { requireUser } from "./auth";

const TABLE = process.env.RENDER ? "predictions" : "predictions_dev";
const BUCKETS = ["0-5", "6-10", "11+"];

export const bucketOf = (runs: number) => (runs <= 5 ? "0-5" : runs <= 10 ? "6-10" : "11+");
export const pointsFor = (pick: string, actual: string) => {
  const gap = Math.abs(BUCKETS.indexOf(pick) - BUCKETS.indexOf(actual));
  return gap === 0 ? 10 : gap === 1 ? 3 : 0;
};

type Over = { matchNo: number; innings: number; over: number };

// innum start aagaadha mudhal over mattum dhaan prediction-ku open
export function openOver(s: { matchNo: number; innings: number }, last?: Over): Over {
  const same = last && last.matchNo === s.matchNo && last.innings === s.innings;
  const over = same ? last.over + 1 : 0;
  if (over < 20) return { matchNo: s.matchNo, innings: s.innings, over };
  return { matchNo: s.innings === 2 ? s.matchNo + 1 : s.matchNo, innings: s.innings === 1 ? 2 : 1, over: 0 };
}

export async function initPredictions(db: Pool) {
  await db.query(`create table if not exists ${TABLE} (
    user_id int not null references users(id) on delete cascade,
    match_no int not null, innings int not null, over_no int not null, bucket text not null, points int,
    primary key (user_id, match_no, innings, over_no))`);
  await db.query(`alter table ${TABLE} enable row level security`);
}

export async function leaderboard(db: Pool) {
  return (await db.query(`select u.id, u.name, coalesce(sum(p.points), 0)::int as points
    from ${TABLE} p join users u on u.id = p.user_id
    group by u.id, u.name order by points desc, u.name limit 20`)).rows;
}

export async function scoreOver(db: Pool, o: Over, runs: number) {
  const actual = bucketOf(runs);
  const [low, mid, high] = BUCKETS.map((pick) => pointsFor(pick, actual));
  await db.query(
    `update ${TABLE} set points = case bucket when '0-5' then $4::int when '6-10' then $5::int else $6::int end
     where match_no = $1 and innings = $2 and over_no = $3`,
    [o.matchNo, o.innings, o.over, low, mid, high]);
}

export function predictionRoutes(app: Express, db: Pool, open: () => Over) {
  app.post("/api/matches/:id/predictions", requireUser(db), async (req, res) => {
    if (req.params.id !== "demo") { res.status(404).json({ error: "Not found" }); return; }
    const { innings, over, bucket } = req.body ?? {};
    if (!BUCKETS.includes(bucket) || !Number.isInteger(innings) || !Number.isInteger(over)) {
      res.status(400).json({ error: "Send innings, over and a bucket: 0-5, 6-10 or 11+" });
      return;
    }
    const o = open();
    if (innings !== o.innings || over !== o.over) {
      res.status(409).json({ error: "Locked. Predictions are open only for the next over" });
      return;
    }
    const r = await db.query(
      `insert into ${TABLE} (user_id, match_no, innings, over_no, bucket) values ($1, $2, $3, $4, $5)
       on conflict do nothing`, [res.locals.user.id, o.matchNo, o.innings, o.over, bucket]);
    if (!r.rowCount) { res.status(409).json({ error: "You already predicted this over" }); return; }
    res.status(201).json({ ok: true });
  });

  app.get("/api/matches/:id/leaderboard", async (req, res) => {
    if (req.params.id !== "demo") { res.status(404).json({ error: "Not found" }); return; }
    res.json({ leaderboard: await leaderboard(db) });
  });
}
