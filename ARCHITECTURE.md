# Architecture

```mermaid
flowchart LR
  B["Browser (React)"] -- "REST" --> S
  S -- "WebSocket: ball, commentary, chat, leaderboard" --> B
  subgraph S["One Node server on Render"]
    Sim["Ball simulator"] --> Mem["Latest 2000 balls in memory"]
    Mem --> Hub["WebSocket hub"]
    API["REST API"]
  end
  S --> DB[("Supabase Postgres")]
  S --> AI["Gemini API"]
  U["UptimeRobot"] -- "/api/health" --> S
```

## Life of a ball
1. The simulator builds the ball with the next `seq` (one about every 2 seconds).
2. It is saved to Postgres, then added to memory and sent to all clients.
3. If the over ended, predictions are scored and the leaderboard is sent.
4. AI commentary arrives later, so it never blocks the feed.

**Reconnect:** the client sends `since=<seq>`. The server replays from memory in one synchronous step, so a live ball cannot slip in between. A new client gets the latest 30. After a restart, balls and match state are reloaded from the database.

## Data model
| Table | Columns |
|---|---|
| users | id, email (unique), name, password (salt and scrypt hash), role |
| sessions | token_hash, user_id, created_at |
| balls | seq (primary key), data (jsonb), state (jsonb) |
| predictions | user_id, match_no, innings, over_no (together the primary key), bucket, points |
| chat | id, user_id, name, text, created_at |

Local runs use `*_dev` tables for balls, predictions and chat. Row level security is on for every table, so Supabase's public API cannot read them.

## Guardrails
- "Ask": code calculates the stats; the AI only words the answer. An answer with a number that is not in the stats is replaced. Limit: this does not prove the number belongs to the right player.
- Commentary: built from that ball only, with the same number check.
- Chat: 5 messages per 10 seconds, a word list, then AI moderation.

## Trade-offs
- One instance with an in-memory cache is simple and fast, but does not scale out.
- 2000 balls are kept to fit the free database.
- If the AI is down, chat still works with the word list only.
- The database connection is encrypted, but its certificate is not verified.
- The token is in localStorage; logout removes it on the device but not on the server. Sessions expire after 7 days.
- Login and signup have no rate limit.
- The second innings does not stop when the target is passed.

## What breaks first at 100,000 fans
The single small server: memory and CPU for that many sockets. Next steps: several WebSocket servers behind a load balancer, Redis pub/sub from one scorer process, shared rate limits in Redis, a CDN for the web app, cached leaderboard, and a paid AI quota.
