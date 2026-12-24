import type { Express, Request, Response, NextFunction } from "express";
import type { Pool } from "pg";
import { randomBytes, scrypt, createHash, timingSafeEqual } from "crypto";
import { promisify } from "util";

// async scrypt: password hash pannumbodhu live balls nikkaadhu
const hashPassword = promisify(scrypt) as (p: string, salt: string, len: number) => Promise<Buffer>;
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

export async function initAuth(db: Pool) {
  await db.query(`create table if not exists users (id serial primary key, email text unique not null,
    name text not null, password text not null, role text not null default 'fan' check (role in ('fan','admin')))`);
  await db.query(`create table if not exists sessions (token_hash text primary key,
    user_id int not null references users(id) on delete cascade, created_at timestamptz not null default now())`);
  await db.query("alter table users enable row level security");
  await db.query("alter table sessions enable row level security");
}

// Bearer token check. role kuduthaa andha role mattum allow
export function requireUser(db: Pool, role?: "admin") {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.replace("Bearer ", "");
    const rows = token ? (await db.query(
      `select u.id, u.email, u.name, u.role from sessions s join users u on u.id = s.user_id
       where s.token_hash = $1 and s.created_at > now() - interval '7 days'`, [sha(token)])).rows : [];
    if (!rows[0]) { res.status(401).json({ error: "Please log in" }); return; }
    if (role && rows[0].role !== role) { res.status(403).json({ error: "Admins only" }); return; }
    res.locals.user = rows[0];
    next();
  };
}

export function authRoutes(app: Express, db: Pool) {
  async function newSession(u: any) {
    const token = randomBytes(32).toString("hex");
    await db.query("insert into sessions (token_hash, user_id) values ($1, $2)", [sha(token), u.id]);
    return { token, user: { id: u.id, email: u.email, name: u.name, role: u.role } };
  }

  app.post("/api/auth/signup", async (req, res) => {
    const { email, password, name } = req.body ?? {};
    if (typeof email !== "string" || !email.includes("@") || typeof password !== "string" ||
        password.length < 6 || typeof name !== "string" || !name.trim()) {
      res.status(400).json({ error: "Enter a name, a valid email and a password of 6+ characters" });
      return;
    }
    const salt = randomBytes(16).toString("hex");
    const hash = (await hashPassword(password, salt, 64)).toString("hex");
    const { rows } = await db.query(
      `insert into users (email, name, password) values ($1, $2, $3)
       on conflict (email) do nothing returning *`,
      [email.toLowerCase(), name.trim().slice(0, 40), `${salt}:${hash}`]);
    if (!rows[0]) { res.status(409).json({ error: "This email already has an account" }); return; }
    res.status(201).json(await newSession(rows[0]));
  });

  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== "string" || typeof password !== "string") {
      res.status(400).json({ error: "Enter email and password" });
      return;
    }
    const { rows } = await db.query("select * from users where email = $1", [email.toLowerCase()]);
    const [salt, saved] = rows[0]?.password.split(":") ?? [];
    const ok = saved && timingSafeEqual(Buffer.from(saved, "hex"), await hashPassword(password, salt, 64));
    if (!ok) { res.status(401).json({ error: "Wrong email or password" }); return; }
    res.json(await newSession(rows[0]));
  });
}
