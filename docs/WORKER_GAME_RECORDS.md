# Games — shared records (small Worker update)

The Games page calls `GET /game-records` and `POST /game-records`. Until the Worker has them, each phone shows only its own records.

Add this to the Worker's `fetch` handler. It needs a KV binding named `GAMES`. Replace `teamFromRequest` with the
function the Worker already uses to turn `Authorization` into a team id (same id as chat's `t`), and `json` with its
JSON + CORS response helper.

```js
if (url.pathname === '/game-records') {
  const records = (await env.GAMES.get('records', 'json')) || {};
  if (request.method === 'GET') return json({ ok: true, records });
  if (request.method === 'POST') {
    const team = await teamFromRequest(request, env);
    if (!team) return json({ ok: false }, 401);
    const { scores = {} } = await request.json();
    let changed = false;
    for (const [id, lowerWins] of [['tetris', false], ['g2048', false], ['mines', true], ['sudoku', true]]) {
      const v = Number(scores[id]), old = records[id];
      if (!Number.isFinite(v) || v <= 0) continue;
      if (!old || (lowerWins ? v < old.v : v > old.v)) { records[id] = { team, v }; changed = true; }
    }
    if (changed) await env.GAMES.put('records', JSON.stringify(records));
    return json({ ok: true, records });
  }
}
```

Scores come from the phone, so they are only as trustworthy as the players. Times are in milliseconds.
