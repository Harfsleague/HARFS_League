# Chat — seen ticks (needs a small Worker update)

The app already sends `POST /chat/read { ts }`. To show who has seen a message, the Worker must also return
everyone's read time from **both** `GET /chat/messages` and `GET /chat/poll`:

```
"reads": { "<team id>": <ms timestamp read up to>, ... }
```

Use the same team ids as the message sender field `t`, and the same value `/chat/read` stores. Signed-in accounts only.

Until then, a message counts as seen only when another account reacted to it or wrote after it.
