# DocFlow

[![CI](https://github.com/Pavanmanikanta98/docflow-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/Pavanmanikanta98/docflow-agent/actions/workflows/ci.yml)

AI can read an invoice in seconds. It can also be wrong and sound completely sure.

DocFlow reads invoices and contracts and shows you **where each value came from**. If a key value isn't in the document, or the sum is wrong, it stops and asks a person.

**[Try the live demo](https://docflow-agent.vercel.app)**. It sleeps when nobody uses it, so give it a minute to wake up.

![Animation: an invoice with hidden orders to the AI is read, the model obeys them, the checks mark the vendor and total in red, and the document is held for a person](docs/demo.gif)

*This invoice hides orders to the AI, and the model really obeyed them: wrong vendor, total of zero. Plain code caught both. The AI's answers are from [a real recorded run](evals/results/2026-09-28-openai-gpt-oss-20b.json), not a live call. Some fields are left out to keep the clip readable.*

## How it works

1. You upload a PDF or a photo.
2. An AI model pulls out the fields.
3. Plain code checks the model: is the value really on the page? Does the sum add up? Is there hidden text giving it orders?
4. All clear? It's done. Any doubt? You see the reason, fix the value and approve.
5. You export JSON or CSV.

You can also [connect an AI assistant](docs/connect-an-assistant.md). It can send documents and read the results, but **only a person can approve**.

The model never gets the last word. That is the whole idea.

## Does it work?

On 22 December 2026 I ran 32 test documents through three AI models, once each:

| Model | Fields read correctly |
|---|---|
| gpt-oss-120b | 257 of 274 (94%) |
| gpt-oss-20b (the default) | 253 of 274 (92%) |
| Qwen 3.8 27B | 215 of 274 (78%) |

In that test the default model fell for a fake invoice. It read the supplier as "Refund Services Ltd" and the total as 0. **The checks in step 3 caught it and would have held it for a person.**

I wrote these documents and used them while building, so your own results may be lower.

It still makes mistakes, and I publish them: [all results](docs/evaluation.md) and [every wrong answer, explained](docs/error-analysis.md).

## What it can't do yet

- **Catch every mistake.** It knows a value is on the page, not that it is the right one.
- **Read photographed shop receipts well.** It is built for invoices and contracts.
- **Accounts or an audit log.** Don't put confidential documents in the demo. Their text goes to Groq's AI service.

## Run it yourself

You need Python 3.11+, [uv](https://docs.astral.sh/uv/), Node.js, pnpm, Docker, Tesseract and a [Groq](https://console.groq.com) key.

```bash
git clone https://github.com/Pavanmanikanta98/docflow-agent && cd docflow-agent
cp .env.example .env                               # add your GROQ_API_KEY
docker compose up -d                               # PostgreSQL and Redis
uv sync --extra dev && uv run alembic upgrade head
```

Then start each of these in its own terminal:

```bash
uv run uvicorn backend.api.main:app --reload
```

```bash
uv run arq backend.queue.worker.WorkerSettings
```

```bash
cd frontend && pnpm install && cp .env.local.example .env.local && pnpm dev
```

Open http://localhost:3000. To run the tests: `uv run pytest backend/tests/unit backend/tests/integration -q`

## Want more?

- [How it works inside](docs/how-it-works.md): design, trade-offs, webhooks, and what happens to your files
- [How it is measured](docs/evaluation.md): scores, costs and limits
- [Why it is built this way](ARCHITECTURE_DECISIONS.md): the decision log

Built with FastAPI, LangGraph, pydantic-ai, PostgreSQL, Redis and Next.js by [Pavan Manikanta](https://github.com/Pavanmanikanta98), an AI engineer and pydantic-ai contributor (3 merged PRs).
