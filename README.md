# Krikbuzz Live

A real-time cricket match centre with AI. Live: https://krikbuzz-live-kbh0.onrender.com (match id `demo`)

## Test logins
| Role | Email | Password |
|---|---|---|
| Fan | fan@test.com | 12345678 |
| Admin | admin@test.com | 12345678 |

## Setup
Needs Node 24, a Postgres URL (Supabase session pooler) and a Gemini API key.

```bash
git clone https://github.com/srikanth121202/krikbuzz-live.git
cd krikbuzz-live/client && npm install && npm run build
cd ../server && npm install
cp .env.example .env    # fill in both values
npm start               # http://localhost:3000
```

Make an admin: sign up, then run `update users set role = 'admin' where email = 'you@example.com';`

## Tests (in `server/`)
- `npm test`: unit tests
- `npm run test:contract`: API contract, against the live link (or `BASE_URL`)
- `npm run test:load`: 50 WebSocket clients and reconnect replay

Result on 25 Dec 2026: contract test passed; 13 of 13 balls reached all 50 clients, with at most 19 ms between the first and last client (fan-out spread from one machine, not end-to-end latency); reconnect replay had no gaps.

## API notes
Endpoints follow the brief. `over` is 0-based, as in the ball data. Predictions are open only for the next over. 10 points for the right bucket, 3 for an adjacent one.

## Feature status
| Feature | Status |
|---|---|
| M1 Auth and roles | Done |
| M2 Live feed | Done. Only the latest 2000 balls are kept |
| M3 Realtime and replay | Done |
| M4 Predictions and leaderboard | Done |
| M5 Chat, rate limit, moderation | Done |
| M6 AI commentary and Ask | Done. Every ball gets an instant template line; AI lines replace it while fans are watching and free quota allows |
| M7 Mobile UI, states, accessibility basics | Done |
| G1 Redis scaling, G2 innings summary, bonus | Not done |

## AI usage log
**In the product:** Gemini for chat moderation, commentary and "Ask the match".

**To build it:** Claude (Anthropic) wrote most of the application code, the tests and the first draft of these docs, and guided the setup step by step.

**My part:** created the accounts and services (GitHub, Render, Supabase, Gemini, UptimeRobot), ran and deployed each step, tested the features in the browser and on a phone, and ran the unit, contract and load tests.

**What broke and the fix:**
- New code was not live: Render needed a manual deploy.
- Making an admin failed the role check in the database because of a trailing space: fixed with an SQL update.
- "Port 3000 in use": an old server was still running.
