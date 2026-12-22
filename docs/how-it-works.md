# How DocFlow works

```mermaid
flowchart LR
    U[You upload] --> Q[Queue]
    Q --> P[Read the page]
    P --> E[Model extracts]
    E --> C[Model scores,<br/>code checks]
    C -->|no doubt| D[Done]
    C -->|any doubt| R[A person reviews]
    R --> D
    D --> X[JSON · CSV · webhook]
```

The upload returns at once. A separate worker does the slow part, so one bad scan can't block
the site.

## The choices that matter

- **Code decides, not the model.** The model gives values and scores. Plain code does the sum,
  looks for each key value in the text, and decides what needs a person.
- **Every doubt has a reason.** The reviewer sees "Subtotal plus tax does not equal the total",
  not just a score.
- **The model can be swapped.** All calls go through `backend/core/llm.py`.
- **A new document type is a plugin** in `backend/plugins/`, with its own fields and rules.
  Uploads also need it in the list in `routes/documents.py`.

## Your files

- The file is never saved to disk or to the database. It sits in Redis and is deleted when the
  document is finished, or after one hour if nobody reviews it.
- The extracted values, the short lines quoted as proof, and any corrections stay in PostgreSQL.
- The text goes to Groq to be read. With `LLM_PROVIDER=ollama` it stays on your machine.

## Webhooks

Off by default. Set `WEBHOOKS_ENABLED=true` and `WEBHOOK_SECRET`, then send `webhook_url` with
the upload. Only public `https` addresses are allowed. Each event is sent once, with no retry.

Check the signature on your side:

```python
import hashlib, hmac, time

def verify(secret: str, body: bytes, timestamp: str, signature: str) -> bool:
    if abs(time.time() - int(timestamp)) > 300:   # reject old or replayed requests
        return False
    expected = hmac.new(secret.encode(), timestamp.encode() + b"." + body, hashlib.sha256)
    return hmac.compare_digest(expected.hexdigest(), signature)
# headers: X-Timestamp -> timestamp, X-DocFlow-Signature -> signature
```

Why each choice was made: [the decision log](../ARCHITECTURE_DECISIONS.md).
