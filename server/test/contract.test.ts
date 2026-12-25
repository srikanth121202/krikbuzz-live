import test from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL || "https://krikbuzz-live-kbh0.onrender.com";

async function call(path: string, body?: object, token?: string) {
  const res = await fetch(BASE + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: (await res.json()) as any };
}

test("API contract", async () => {
  assert.deepEqual((await call("/api/health")).data, { status: "ok" });

  const user = { email: `contract${Date.now()}@test.com`, password: "secret123", name: "Contract" };
  const signup = await call("/api/auth/signup", user);
  assert.equal(signup.data.user.role, "fan");
  const login = await call("/api/auth/login", user);
  const token = login.data.token;
  assert.ok(token);
  assert.equal((await call("/api/auth/login", { ...user, password: "wrong-one" })).status, 401);

  assert.equal((await call("/api/matches")).status, 200);
  const { balls } = (await call("/api/matches/demo/balls?since=0")).data;
  assert.ok(balls.every((b: any, i: number) => i === 0 || b.seq > balls[i - 1].seq));

  assert.equal((await call("/api/matches/demo/simulate", {})).status, 401);
  assert.equal((await call("/api/matches/demo/simulate", {}, token)).status, 403);
  const late = await call("/api/matches/demo/predictions", { innings: 1, over: 99, bucket: "0-5" }, token);
  assert.equal(late.status, 409);
  assert.equal((await call("/api/matches/demo/chat", { text: "you idiot" }, token)).status, 422);
  assert.equal((await call("/api/matches/demo/leaderboard")).status, 200);
  const ask = await call("/api/matches/demo/ask", { question: "who is the top scorer?" }, token);
  assert.equal(typeof ask.data.answer, "string");
});
