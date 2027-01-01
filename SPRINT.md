# Sprint Planner — docflow-agent

Single source of truth for what is in flight, what is deferred, and what is
parked. Update each entry as it lands.

**How to run a task with Claude Code** (paste into a fresh session in this repo):

```text
Read CLAUDE.md and SPRINT.md. Do task V1-<n> only.
First: git checkout main && git pull && git checkout -b <branch from the task>.
Show me your plan (files + tests) before editing. Write the failing test first.
When finished: run unit + integration tests and ruff, paste results,
tick the task in SPRINT.md, and list anything you found under "Open polish".
Do not merge. I review the diff and open the PR myself.
```

---

## Current sprint — v1.1: an eval gate you can trust

Source: DocFlow spec v1.1 §3 (13 Nov 2026) and the 17 Nov plan delta (R4 item 1:
preregistered thresholds, 3 runs per case, grader agreement, run config).
One issue = one branch = one PR. Pavan reviews and merges.

- [x] **#39** `fix/eval-runner-scoring` — the runner scores every schema field
      (a missing label means null, as the pytest suite already does) and reports
      rate-limited cases as errored instead of wrong.
      *Evidence:* `run_eval.py::scored_fields`, `aggregate`; `retry.py` (shared with
      the judge eval); `test_eval_runner.py` (5 tests).
- [x] **#40** `feat/eval-usage-and-run-config` — per-case latency, tokens and cost;
      p50/p95; run config (model, prompt hash, temperature, library version).
      *Evidence:* `run_config.py`, `run_stats.py`, result files gain `run_config`
      and `usage`; `test_eval_usage.py` (8 tests). No numbers until a live run.
- [x] **#41** `feat/eval-thresholds-and-repeats` — `evals/thresholds.toml` committed
      before the run, `--runs 3` with mean/min/max, `check_gate.py`.
      *Evidence:* thresholds in their own commit ("evals: preregister thresholds");
      `thresholds.py`, `run_stats.repeat_summary`, `run_eval --runs/--slice`,
      `check_gate.py`; `test_eval_gate.py` (9 tests, incl. a broken field → exit 1).
- [ ] **#42** `ci/eval-gate` — GitHub Actions eval gate on PRs that touch prompts,
      models or the pipeline. Needs the `GROQ_API_KEY` repo secret (Pavan).
      *Status:* workflow written (`.github/workflows/eval-gate.yml`); the exact CI
      command line was run locally with a stand-in model that breaks fields →
      gate exit 1. Not ticked until the secret exists and one live gate run is green.
- [ ] **#43** `feat/grader-agreement` — blind-label export + agreement/kappa.
      Needs Pavan's 30 human labels.
      *Status:* tooling done (`grader_agreement.py` export / judge / report,
      `check_gate --agreement`; `test_grader_agreement.py`, 7 tests). Not ticked
      until the 30 labels exist and the agreement % is committed.
- [ ] **#44** `fix/invoice-subtotal-null` — error analysis of every wrong field +
      fix for the top category, before/after on the same 32 documents.
      *Status:* `docs/error-analysis.md` (65 wrong fields, 9 categories), invoice
      plugin prompt + field descriptions fixed, `test_invoice_subtotal_rule.py`.
      Not ticked until the before/after live run is committed.
- [x] **#45** `docs/readme-evaluation-v1.1` — README Evaluation section; remove
      claims the data contradicts.
      *Evidence:* README "Evaluation" (eval gate, error analysis, past results with
      the scorer differences), "Rate limits and cost", "Known limitations"; no new
      number — gate, 3-run, cost and agreement figures say "not measured yet".
- [ ] **#46** tracing — waiting for Pavan's OK on the OpenTelemetry dependency.

## Next level — from 26 Dec 2026

Order chosen by Pavan: 1 assistants, 2 data out after approval (#60), 3 a real eval gate and
documents we did not write, 4 tracing (#46). No login.

- [x] AI assistants can use DocFlow through an MCP server; they can never approve (ADR 010).
      *Evidence:* `backend/mcp_server/`, `backend/core/assistant_codes.py`,
      `test_assistant_codes.py`, `test_mcp_server.py`.
- [ ] Documents that get stuck when Redis fails (see "Open polish").

## Side sprint — 22 Dec 2026: values with receipts, new UI

Asked for by Pavan outside the v1.1 list. Branch `feat/verified-extraction`.

- [x] Evidence check, injection check, per-field routing (ADR 009).
      *Evidence:* `backend/core/evidence.py`, `pipeline.py::field_reasons`,
      `test_evidence.py`, `test_validate_routing.py`, `evals/results/2026-12-22-evidence.json`.
- [x] Reviewer can correct values before approving; CSV is clean.
      *Evidence:* `backend/core/corrections.py`, `test_review_corrections.py`.
- [x] New UI: replay of recorded runs, three sample PDFs, one review screen for desktop
      and phone. *Evidence:* `frontend/components/desk/`, `test_demo_cases.py`; checked in
      a real browser against a local stand-in model. No automated browser test yet.
- [x] One live run of each sample against real Groq, on three models: clean passed; wrong
      total and hidden instructions were held on all three.
- [x] Three models on the 32 documents, one run each. *Evidence:*
      `evals/results/2026-12-22-*.json`, `docs/evaluation.md`.

- [x] README cut to one page; `docs/how-it-works.md` and `docs/evaluation.md` are one page
      each. The old long text is in git history.

- [x] Home page: the German example is now a freelancer's invoice, scores are from the 22 Dec
      run, and the question comparing us with other products is gone.

- [x] README shows a 17-second clip of a real recorded run (`docs/demo.gif`) instead of a
      still picture made with a stand-in model. `docs/review-screen.png` is now unused.

- [x] **#59** The tour now follows the page you are on (home, your documents, review) and
      works on phones. Before, it only pointed at menu links and its last card was cut off.
      *Evidence:* `frontend/lib/tour.json`, `frontend/scripts/tour-targets.test.mjs`, which
      CI now runs; clicked through in a real browser on desktop and phone sizes.

## Previous sprint — Ship v1 (target: 27 Sep 2026, about 17 hours)

**Goal:** a live, tested, measured, honest demo that holds up when an interviewer
opens the repo or asks "how did you measure that?".

**Order matters.** V1-0 to V1-6 must be done before the URL is public, because the
current code exposes other visitors' documents and allows server-side requests to
any URL.

### Status — 11 Sep 2026 (night)

Code for V1-0 through V1-5 is written as stacked commits.
V1-6 to V1-9 below are written up as implementation sketches, not code yet.

**Audited 18 Sep 2026.** V1-0 to V1-5 are merged (PR #8, #9). Each box below was
checked against the code; ticked boxes carry the evidence, unticked ones say what
is missing. Suite: 57 unit + integration tests pass locally and in CI, ruff clean,
`uv lock --check` clean, `docker build -f backend/Dockerfile .` succeeds.

Checked so far (cloud sandbox, stand-ins where packages were unavailable): parser
routing + PNG OCR tests pass; all 17 webhook unit tests pass; the README signature
snippet verifies against `connectors.sign`.

Decisions taken while implementing (Pavan: adding is OK, deleting is not):
- **V1-3** first gated the `X-LLM-Key` feature behind `ALLOW_USER_LLM_KEY` (any junk
  value in that header had been skipping all rate limits). It has since been removed
  outright — see ADR 003.
- **V1-5** adds `WEBHOOKS_ENABLED` (default `false`) and `WEBHOOK_SECRET`.
  Header names are unchanged.
- **V1-4** gates on `subtotal + tax = total` (new optional invoice fields) instead of
  summing line-item amounts that never existed, records why a document is held
  (`math_mismatch`, `low_confidence:0.62`) and shows it on the review screen. The LLM
  now returns only scores — it can no longer set the pipeline status itself.
- Nothing was deleted. Candidates for removal are listed under
  "Proposed removals" below for Pavan to approve.

### Schedule — now to release (fits around Saatwika work + 15 applications/week)

About 1 hour on weekday evenings, 3 hours on weekend days. Job applications come first
each day; DocFlow gets the time after.

| Date | Task(s) | Time | Done when |
|---|---|---|---|
| Sat 12 Sep | V1-0 repo hygiene · V1-1 deps + Dockerfile · V1-2 image uploads | 3 h | `docker build` works, OCR + image tests green |
| Sun 13 Sep | V1-3 remove key header · V1-4 math gate | 3 h | 4 new gate/routing tests green |
| Mon 14 Sep | V1-8 CI (so every later PR is checked) | 45 min | CI green on a PR |
| Tue 15 – Wed 16 Sep | V1-5 webhooks + SSRF guard | 2 h | signature, retry-key and SSRF tests green |
| Thu 17 – Fri 18 Sep | V1-6 demo session isolation | 1.5 h | cross-session 404 tests green |
| Sat 19 Sep | V1-7 metrics + eval runs on 2 models | 2.5 h | 2 files in `evals/results/`; fill resume numbers |
| Sun 20 Sep | V1-9 deploy + browser smoke test | 3 h | live URL passes all 5 smoke checks |
| Mon 21 – Fri 25 Sep | Buffer: fix whatever the smoke test found (Open polish) | ≤ 3 h | no open blocker |
| Sat 26 Sep | V1-10 README, diagram, Loom | 2 h | README claims all link to code or results |
| **Sun 27 Sep** | **Release v1.0.0** (checklist below) | 1 h | tag + GitHub Release published |

If a day slips, move the row, not the order. If you are more than 3 days behind on
23 Sep, cut V1-7's second model run, not tests or V1-6.

### Release checklist — v1.0.0 (Sun 27 Sep)
- [ ] All V1 tasks ticked; CI green on `main`; no open blocker in "Open polish".
- [ ] Live URL works from a fresh browser + phone; first-load delay noted in README.
- [ ] README numbers match the files in `evals/results/`.
- [ ] `git tag v1.0.0 && git push --tags`; GitHub Release notes: what it does, links
      (live, Loom), eval table, known limitations, what's deferred.
- [ ] Pin the repo on GitHub; add live + video links to the resume project line.
- [ ] Move this sprint to "Past sprints". Feature work stops here.

### V1-0 · Repo hygiene — `chore/repo-hygiene` — 30 min
- [x] `git stash list`; `git stash show --include-untracked --name-only stash@{0}`.
      Recover `ROADMAP.md`, `ARCHITECTURE_AUDIT.md`, `MARKET_ANALYSIS.md` if present.
      *Decided 24 Sep:* all three are in `stash@{0}` and stay there — see "Private notes"
      below. Nothing to recover into the repo.
- [x] Move `BUSINESS_PLAN.md`, `ROADMAP.md`, `ARCHITECTURE_AUDIT.md`,
      `MARKET_ANALYSIS.md` out of the repo (private notes folder). They contain claims
      the code does not support ("SOC-2 ready", audit logs, $150k roles).
      *Decided 24 Sep:* they stay where they are, ignored rather than moved — see
      "Private notes" below. `BUSINESS_PLAN.md` sits at the repo root, untracked, and is
      ignored twice over (`.gitignore` and `.git/info/exclude`); the rest are in the stash.
- [x] README: replace "DeepEval test suite with 20+ cases and accuracy metrics" with
      "deterministic evaluation harness: 20 golden cases (10 invoices, 10 contracts)".
      Remove the `docker-compose up` → frontend/backend claim (compose only runs
      Postgres + Redis). Fix the pydantic-ai line to "3 merged PRs".
      *Evidence:* README has no DeepEval mention; `docker compose up -d  # local
      PostgreSQL + Redis only`; "pydantic-ai contributor (3 merged PRs)". The case count
      moved on with V1-7 — the README now says 32 hand-labelled cases (20 clean, 12
      adversarial), which is what the golden files hold.
- **Done when:** repo root has only code + honest docs; tests still green.

### V1-1 · Make it installable and deployable — `fix/ocr-deps-dockerfile` — 1.5 h
- [x] `backend/agents/parser.py` imports `pytesseract`, but it is not in
      `pyproject.toml` or `requirements.txt` (Pillow only arrives indirectly through
      pdfplumber). A fresh install crashes the worker on import. Declare `pytesseract`
      and `pillow` explicitly (confirm with Pavan first — RULES.md).
      *Evidence:* `pyproject.toml:25-26`, `requirements.txt:28-29`, both in `uv.lock`.
- [x] Add `backend/Dockerfile` (python 3.12 slim + `apt-get install tesseract-ocr`),
      used by both the API and the worker.
      *Evidence:* `backend/Dockerfile` (python:3.12-slim, tesseract-ocr, `uv sync
      --frozen --no-dev`), modes in `backend/start.sh`. Built on 18 Sep; inside the
      image the parser read "INVOICE 4471 TOTAL 715.00" from a generated PNG and from
      an image-only PDF with an empty text layer.
- [x] Unit test: parser returns text for a tiny generated scanned-style PDF (image-only
      page) — skip with a clear reason if the tesseract binary is missing.
      *Evidence:* `test_parser.py::test_scanned_pdf_is_read_with_ocr`, skipped via
      `requires_tesseract` when the binary is missing. It runs (not skips) locally and
      in CI, which installs tesseract.
- **Done when:** `docker build` works and the OCR test passes inside the container.

### V1-2 · Image uploads actually work — `fix/image-upload-parsing` — 45 min
- [x] Upload accepts `image/png` and `image/jpeg`, but the parser always opens bytes
      with `fitz.open(..., filetype="pdf")`, so every image upload fails.
      Pass the MIME type into the pipeline; send images straight to Tesseract.
      *Evidence:* `extract_text(file_bytes, mime_type)` routes images to
      `extract_text_from_image` (`parser.py:91-101`); the worker passes
      `doc.document_mime_type` (`worker.py:38`) into the pipeline (`pipeline.py:54`).
- [x] Tests: PNG bytes → OCR path is used; PDF bytes → PyMuPDF path is used.
      *Evidence:* `test_parser.py::test_images_go_to_ocr_not_the_pdf_path`,
      `test_pdfs_go_to_the_pdf_path`, `test_png_upload_is_read_with_ocr`,
      `test_unsupported_mime_type_is_rejected`.

### V1-3 · Close the hidden BYOK path — `fix/llm-key-header-gate` — 1 h
- [x] Gate `X-LLM-Key` handling (middleware bypass, upload route, `_resolve_model`)
      behind `ALLOW_USER_LLM_KEY=false`. Deleting the code is a proposed removal.
      *Superseded:* removed outright instead of gated (ADR 003, PR #9). No code in
      `backend/` reads the header or the flag; two comments still mention them (see
      Open polish). `test_llm_key_handling.py::test_llm_key_header_does_not_bypass_limits`.
- [x] `backend/core/llm.py` writes the key into `os.environ` on every call, making it
      process-wide (a user key stays there if no server key is set). Build the
      Groq/OpenAI model with an explicit provider object instead — no env mutation.
      *Evidence:* `GroqModel(..., provider=GroqProvider(api_key=key))` and the OpenAI
      equivalent (`llm.py:65`, `llm.py:79`); nothing in `backend/` writes `os.environ`.
- [x] Test: building a model does not change `os.environ`.
      *Evidence:* `test_llm_key_handling.py::test_groq_model_with_explicit_key_does_not_touch_environment`
      and `test_groq_model_with_server_key_does_not_touch_environment`.

### V1-4 · Fix the invoice math gate — `fix/invoice-math-gate` — 2 h
Current bug: `InvoiceFields.line_items` is `list[str]` and there is no `tax_amount`,
so the gate sums 0 and sends almost every invoice with line items to review.
The validator's `status` is also ignored by `route_after_validate`.
- [x] Add optional `subtotal` and `tax_amount` to `InvoiceFields` (keep `line_items`
      as strings — the eval suite depends on that shape).
      *Evidence:* `plugins/invoice.py:22-25`; `line_items` stays `list[str]`
      (`plugins/invoice.py:34`); `test_validator_gate.py::test_invoice_schema_has_subtotal_and_tax`.
- [x] Gate: if `subtotal`, `tax_amount` and `total_amount` are all present and
      `abs(subtotal + tax_amount - total_amount) > 0.01` → force review and record
      the reason. If any is missing → skip the gate (do not punish missing data here).
      *Evidence:* `validator.py::check_arithmetic`, `MATH_TOLERANCE = 0.01`
      (`validator.py:82-114`).
- [x] Record why a document went to review, e.g.
      `extraction_results["_review_reasons"] = ["math_mismatch"]` or
      `["low_confidence:0.62"]`, and show it on the review screen.
      *Evidence:* `low_confidence:` reason built in `pipeline.py:103`, stored as
      `_review_reasons` in `worker.py:60`, shown as "Held for review" with a readable
      sentence in `frontend/app/review/[id]/page.tsx` (`describeReviewReason`).
- [x] Tests (pure function + routing with `TestModel`/`FunctionModel`):
      math OK → gate passes; mismatch → awaiting_review with reason;
      missing subtotal → gate skipped; low confidence → review with reason.
      *Evidence:* `test_validator_gate.py::test_numbers_that_add_up_pass`,
      `test_validate_routing.py::test_math_mismatch_routes_to_review_with_reason`,
      `test_validator_gate.py::test_missing_or_unusable_numbers_skip_the_gate`,
      `test_validate_routing.py::test_low_confidence_routes_to_review_and_says_the_score`.
- [x] Add `subtotal`/`tax_amount` to golden invoices where the input text has them.
      *Evidence:* `backend/tests/evaluation/golden/invoices.json` — all four cases
      carry both labels (`inv_003_multiple_items` has no tax line in its input text,
      so `tax_amount: null` there is correct, not missing): `inv_001_standard`
      (subtotal 650.0, tax 65.0), `inv_003_multiple_items` (subtotal 26450.0),
      `inv_004_non_usd_currency` (subtotal 1050000.0, tax 189000.0),
      `inv_007_european_format` (subtotal 12800.0, tax 2432.0). Landed as part of
      the design-sprint golden-set expansion; this tick was the only thing missing.

### V1-5 · Webhooks: safe and actually idempotent — `fix/webhook-signing-ssrf` — 2 h
- [x] Idempotency key is `uuid4()` per send, so retries look like new events.
      Use `f"doc-{document_id}-{event}"`.
      *Evidence:* `connectors.py::idempotency_key` returns exactly that.
- [x] Sign `f"{timestamp}.{body}"` (so the timestamp can't be replayed with a new body);
      secret from `settings` (no `"dummy_secret"` default); timeout from
      `settings.webhook_timeout_seconds`; log failures instead of `print`.
      *Evidence:* `connectors.py::sign` HMACs `timestamp + b"." + body`; the secret is
      `settings.webhook_secret` and nothing is sent when it is empty; the client uses
      `settings.webhook_timeout_seconds`; failures go to `logger.warning`, no `print`.
- [x] SSRF guard: `webhook_url` comes from a public form. Allow `https` only and reject
      hosts resolving to private, loopback or link-local IPs. Add `WEBHOOKS_ENABLED`
      (default `false` on the public demo).
      *Evidence:* `connectors.py::validate_webhook_url` (https only, every resolved
      address must be `is_global`, IPv4-mapped IPv6 unwrapped), called at upload
      (`routes/documents.py:70`) and again before sending; `webhooks_enabled: bool =
      False` in `config.py`; redirects are not followed.
- [x] Tests: signature verifies with the documented recipe; retry sends the same key;
      `http://127.0.0.1`, `http://169.254.169.254` and `https://10.0.0.5` are rejected.
      *Evidence:* `test_webhooks.py::test_signature_matches_documented_recipe`,
      `test_resending_the_same_event_reuses_the_idempotency_key`,
      `test_rejects_non_public_or_non_https_urls` (http, 127.0.0.1, 169.254.169.254,
      10.0.0.5, a public name resolving to 192.168.x, ::1, ::ffff:127.0.0.1).
- [x] README: a 6-line "verify our webhook signature" snippet.
      *Evidence:* README.md:91-100, the same recipe the signature test checks.

### V1-6 · Demo isolation without login — `fix/demo-session-isolation` — 1.5-2 h

**Done (14 Sep 2026).** 66 unit + integration tests pass, `ruff check backend`
clean. See ADR 004. Two corrections to the sketch below, found while doing it:
`GET /usage` was also taking identity from the caller (a `session_id` query
parameter defaulting to `anonymous`, so anyone could read anyone's quota) and now
uses the same dependency; and the PDF preview could not keep pointing an
`<iframe>` at the file route, because a browser will not put a custom header on an
iframe's own request — it now fetches the bytes with the header and shows a blob
URL. The ownership check lives in one dependency, `get_owned_document`, rather
than being repeated in four route bodies.

**Problem.** Every visitor uploads as `tenant_id=demo-tenant-id` (hardcoded in
`DocumentUploader.tsx:31` and `documents/page.tsx:21`), and `GET /documents/{id}`,
`/{id}/file`, `/{id}/export` and `POST /{id}/review` never check the tenant at all.
Anyone can list, read, export and approve anyone else's document.

**Approach.** The browser already creates a stable id (`getSessionId()` in
`frontend/lib/api.ts`) and sends it on every request as `X-Session-Id`. Use that as
the tenant id server-side, and stop accepting a tenant from the query string or form,
so a caller cannot name someone else's tenant.

**Files**
- `backend/api/deps.py` — new `get_tenant_id(request) -> str`: read `X-Session-Id`,
  400 when missing or shorter than 8 characters.
- `backend/api/routes/documents.py` — upload takes the tenant from the dependency
  (drop the `tenant_id` form field); list/get/file filter by it and 404 on mismatch.
- `backend/api/routes/review.py`, `export.py` — same dependency, 404 on mismatch.
- `frontend/components/DocumentUploader.tsx`, `app/documents/page.tsx`,
  `app/review/[id]/page.tsx` — remove the hardcoded tenant; no new header work needed.
- `ARCHITECTURE_DECISIONS.md` — note under ADR 001: client installs are single-tenant,
  `tenant_id` stays on every table and isolates demo sessions.

**Tests** (`backend/tests/integration/test_tenant_isolation.py`)
- upload as session A → get / file / export / review as session B → 404 each
- no `X-Session-Id` → 400
- list only returns session A's documents
- `backend/tests/integration/test_usage_count.py`: the usage badge reads the same
  per-session counter the rate limiter increments, and ignores `?session_id=`

**Watch out.** Existing upload tests send `tenant_id` as a form field — update them.
Old rows keep `demo-tenant-id` and become invisible; that is fine for a demo.
The integration fixtures moved to `backend/tests/integration/conftest.py` so the
new module can share them. `backend/tests/conftest.py` (V1-8) only sets the
environment and does not overlap with it.

### V1-7 · Measure it — `feat/eval-results-and-metrics` — 2.5-3 h

**Done (28 Sep 2026).** 77 unit + integration tests pass, ruff clean.
Metrics infrastructure complete and evaluated on real 32-case golden set.

- [x] `backend/core/metrics.py` — `timed(name)` context manager that records
      elapsed time and re-raises exceptions. Test: `test_metrics.py::test_timed_records_duration`,
      `test_timed_with_none_metrics`, `test_timed_reraises_exceptions`,
      `test_timed_multiple_timings`.
      *Evidence:* `backend/core/metrics.py` (37 lines, no dependencies).

- [x] `backend/agents/parser.py` — `extract_text_with_method()` returning
      `(text, method)` where method is `"pymupdf"`, `"pdfplumber"`, `"ocr"`, or
      `"image-ocr"`. `extract_text()` wraps it. Tests verify routing for each method.
      *Evidence:* `parser.py:91-131`, `test_parser.py::test_extract_text_with_method_for_images`,
      `test_extract_text_with_method_returns_pymupdf_for_digital_pdf`,
      `test_extract_text_with_method_with_unsupported_mime`.

- [x] `backend/agents/extractor.py` — `extract_fields_with_usage()` returning
      `(fields, usage)` from pydantic-ai's `result.usage` (property, not method).
      `extract_fields()` wraps it, keeping the evaluation suite's existing callers
      working. Tests: `test_extract_fields_with_usage_returns_fields_and_usage`,
      `test_extract_fields_with_usage_contract`.
      *Evidence:* `extractor.py:26-51`, `test_extractor.py::test_extract_fields_with_usage*`.

- [x] `backend/core/pipeline.py` — parse, extract, validate nodes now collect timings
      via `timed()` and store parse method, input/output token counts in state.
      `extraction_results["_metrics"]` flows from the graph to the DB row.
      *Evidence:* `pipeline.py:17-18` (imports), `parse_node:53-77` (parse_method,
      timing), `extract_node:80-104` (token counts, timing), `validate_node:107-125`
      (timing), `DocFlowState:38` (metrics field).

- [x] `backend/queue/worker.py` — initial state includes `"metrics": {}`;
      pipeline results' metrics are embedded as `_metrics` in extraction_results.
      *Evidence:* `worker.py:47` (initial state), `worker.py:56-61` (storage).

- [x] `backend/tests/evaluation/run_eval.py` — CLI script: load golden invoices +
      contracts (18 + 14), run extraction on each via a specified model, score
      field-by-field using deterministic matchers (reused from `conftest.py`),
      aggregate results, write `evals/results/<YYYY-MM-DD>-<model-slug>.json`,
      print markdown table to stdout. Handles 429 retries via exponential backoff.
      *Evidence:* `run_eval.py` (376 lines). Run command: `DATABASE_URL=... REDIS_URL=...
      uv run python -m backend.tests.evaluation.run_eval --model openai/gpt-oss-20b`.

- [x] Evaluation run on 28 Sep 2026 via `openai/gpt-oss-20b`, and a second run on
      29 Sep 2026 via `openai/gpt-oss-120b` (the two-model comparison the original
      task asked for, done with the new metrics infra instead of hand logs).
      *Evidence:* `evals/results/2026-09-28-openai-gpt-oss-20b.json` (235/261,
      90.0%, wall clock 133.97s) and `evals/results/2026-09-29-openai-gpt-oss-120b.json`
      (243/261, 93.1%, wall clock 142.74s). Both real runs, same 32-case golden set.

- [x] `README.md` — Evaluation section rewritten with real numbers from both runs.
      Per-field accuracy table for both models, weakest field (`termination_clause`,
      29% on both), how to reproduce, no invented numbers.
      *Evidence:* `README.md` Evaluation section, "28-29 Sep 2026" subsection.

### V1-8 · CI — `chore/github-actions-ci` — 45-60 min

**Done (15 Sep 2026).** `.github/workflows/ci.yml` runs the backend job (ruff +
57 unit/integration tests, tesseract installed, `uv sync --locked`) and the
frontend job (`pnpm lint`, `pnpm build`) on every push and pull request.
`backend/tests/conftest.py` fills in the six required settings only when the
repo root has no `.env`; verified locally by moving `.env` aside. Two breakages
that would have made CI red on day one were fixed on the same branch — see the
ticked items under "Open polish". Branch protection on `main` still has to be
switched on by hand.

**Files**
- `backend/tests/conftest.py` — set dummy `DATABASE_URL`, `REDIS_URL`,
  `CONFIDENCE_THRESHOLD`, `MAX_UPLOAD_SIZE_MB`, `ENVIRONMENT`,
  `WEBHOOK_TIMEOUT_SECONDS` **only when no `.env` exists at the repo root**, so local
  runs keep using `.env` and CI runs without one.
- `.github/workflows/ci.yml` — two jobs on push and PR:
  - backend: `apt-get install -y tesseract-ocr`, `astral-sh/setup-uv`,
    `uv sync --extra dev`, `uv run ruff check backend`,
    `uv run pytest backend/tests/unit backend/tests/integration -q`
  - frontend: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm build` with a dummy
    `NEXT_PUBLIC_API_URL`
- `README.md` — CI badge.

**Watch out.** No secrets in CI, so the evaluation suite must stay out of it. Turn on
branch protection for `main` (PR + green CI) in GitHub settings by hand.

### V1-9 · Deploy — `chore/deploy` — 3 h plus waiting

**Shape.** Vercel (frontend) → Render web service running `backend/Dockerfile` with
`bash backend/start.sh all` (API + ARQ worker in one container, because Render's free
plan has no background workers) → Neon PostgreSQL + Upstash Redis.

**Steps**
1. Neon project, Upstash database, copy both connection strings.
2. Render web service: Docker, `backend/Dockerfile`, health check path `/health`,
   env: `DATABASE_URL`, `REDIS_URL`, `GROQ_API_KEY`, `ENVIRONMENT=production`,
   `ALLOWED_ORIGINS=<vercel url>`, `CONFIDENCE_THRESHOLD=0.75`, `MAX_UPLOAD_SIZE_MB=10`,
   `WEBHOOK_TIMEOUT_SECONDS=10`, `WEBHOOKS_ENABLED=false`.
3. Run `alembic upgrade head` once against Neon (locally with the Neon URL is simplest).
4. Vercel: root `frontend/`, env `NEXT_PUBLIC_API_URL=<render url>`,
   `NEXT_PUBLIC_CONTACT_EMAIL`.
5. Smoke test in the browser: digital PDF → completed; scanned PDF → OCR path;
   invoice with a wrong total → review with `math_mismatch` (after V1-4); approve →
   export JSON and CSV; a second browser cannot see the first browser's documents.
   Any documents uploaded before V1-6 are filed under `demo-tenant-id` and will not
   appear for anyone — expected, not a deploy failure.

**Watch out.** Free Render web services sleep after 15 minutes, so the first request
can take about a minute — say so in the README and in the Loom. Free Neon databases
expire 30 days after creation, so create it close to the release and keep a seed script.
Check both providers' current free-tier terms on the day.

### V1-10 · README, diagram, Loom — `docs/v1-readme-loom` — 2 h
- [ ] README top: one-line what it does, live link, Loom link, CI badge, architecture
      diagram (Mermaid), eval table, "Design decisions and trade-offs" (queue vs inline,
      deterministic checks vs LLM self-grading, deterministic eval metrics vs
      LLM-as-judge, single container vs separate worker), "Known limitations".
- [ ] Loom (≤3 min): upload scanned invoice → processing → review screen shows reason
      → approve → export. Then 30 s on the eval table.
- [ ] Then run the release checklist above.

**Sprint exit:** live URL + Loom + green CI + eval table. Then stop feature work.

---

## Design sprint — Sep 2026

Groq free-tier capacity, chunking for oversized documents, a cost model, real
OCR data, and a DeepEval judge for contract free text. ADRs: `ARCHITECTURE_DECISIONS.md`
ADR 006 (token budget + chunking + cost model), ADR 007 (OCR evaluation), ADR 008
(DeepEval judge). Branches stack: 1 → 2 → 3 → 4 → 7 (7 also merges 5 and 6 into
itself only — nothing here merges into `main`).

- [x] **0b** — Scanned invoice dataset: CORD-v2 (CC BY 4.0), 50 docs from the test
      split, scored on vendor/subtotal/tax/total/line_items only. SROIE dropped
      (license unverifiable). `evals/datasets/`.
      *Evidence:* `evals/datasets/cord-v2/` (50 images + `labels.json`),
      `evals/datasets/README.md`, `evals/datasets/cord-v2/LICENSE.md`.
- [x] **1** `docs/adr-006-008` — ADR 006/007/008, CLAUDE.md rule 7, this section.
      *Evidence:* `ARCHITECTURE_DECISIONS.md` ADR 006/007/008.
- [x] **2** `feat/token-budget` (base 1) — Redis token bucket (TPM/RPM/TPD/RPD),
      `reserve`/`settle`/`sync_from_headers`, worker defers instead of failing on
      capacity, per-session in-flight cap, `waiting_for_capacity` status,
      `scripts/fake_groq.py`, `scripts/load_test.py`.
      *Evidence:* `backend/core/token_budget.py`, `backend/queue/worker.py`
      (`_defer_for_capacity`), `evals/results/2026-09-24-load-test.json`
      (30 small + 1 large doc, 0 failures, against `scripts/fake_groq.py`).
- [x] **3** `feat/big-doc-chunking` (base 2) — page-boundary chunking above
      `LLM_MAX_REQUEST_SHARE`, per-field merge policies, `chunk_conflict:<field>`,
      round-robin fairness, re-run load test with a large doc.
      *Evidence:* `backend/core/chunking.py`, `backend/core/chunk_merge.py`,
      `backend/core/chunk_state.py`; load test above includes the large doc.
- [x] **4** `feat/cost-model-and-batch` (base 3) — `backend/core/pricing.py`,
      `scripts/cost_report.py`, `scripts/bulk_submit.py` (Batch API, mocked only —
      needs the paid Developer tier, not run live).
      *Evidence:* `backend/core/pricing.py` (pricing verified live 24 Sep 2026
      against `GET /openai/v1/models`), `evals/results/2026-09-24-cost.json`
      (honestly reports per-doc cost as "not measured yet" — no run has
      per-case token usage).
- [x] **5** `eval/ocr-real` (base 1) — synthetic degraded scans (Set A) + CORD-v2
      (Set B), CER/WER via `jiwer`, field-accuracy gap vs text layer, preprocessing
      experiment, CI CER guard.
      *Evidence:* `backend/core/ocr_synthetic.py`, `backend/core/ocr_metrics.py`,
      `backend/tests/evaluation/run_ocr_eval.py`,
      `backend/tests/unit/test_ocr_cer_guard.py`; live run 26 Sep 2026, 0 failures,
      `evals/results/2026-09-26-ocr-openai-gpt-oss-20b.json` (Set A baseline 86.25%,
      Set B 35.5% on 50/50 scored). README "OCR robustness (ADR 007)".
- [x] **6** `eval/deepeval-judge` (base 2) — GEval judge (gpt-oss-120b) for contract
      `termination_clause`/`key_obligations` only, calibration controls,
      `evals/judge_calibration.csv`, `docs/deepeval.md`.
      *Evidence:* `backend/core/deepeval_judge.py`, `backend/tests/evaluation/
      judge_calibration.py`, `backend/tests/evaluation/run_judge_eval.py`,
      `docs/deepeval.md`, `evals/judge_calibration.csv`; live run 26 Sep 2026,
      calibration passed (positive 1.0, negative 0.0-0.067),
      `evals/results/2026-09-26-judge-openai-gpt-oss-20b.json` (GEval avg 0.993
      termination_clause / 0.946 key_obligations vs fuzzy's 35.7% pass rate on
      termination_clause). README "Free-text field judge (ADR 008)".
- [x] **7** `integration/design-2026-09` (base 4, merges 5 + 6 in) — full suite +
      ruff green, README Evaluation/Rate-limits-and-cost/Known-limitations
      rewritten, SPRINT.md ticks with evidence.
      *Evidence:* this branch — 215 unit/integration tests pass, `ruff check`
      clean; README "Evaluation" (OCR + judge subsections), "Rate limits and
      cost", "Known limitations" sections; this checklist.

**R5 reversed.** The "Proposed removals" table below lists removing `deepeval` as
a dev dependency (unused at the time). ADR 008 reverses that: `deepeval` is kept,
moved to a new `eval` extra (pinned, not installed in CI), and scoped to judging
contract free-text fields only.

---

## Deferred — until an offer or a paying client asks

- Vendor name normalisation and duplicate-invoice detection
- Audit log (who changed which field, when) + login (NextAuth) for client installs
- Bounding-box highlight on the PDF in the review screen; multi-page table reconstruction
- ERP / Google Sheets / QuickBooks connectors
- Confidence calibration monitoring
- Porting the eval harness to `pydantic_evals` (nice depth signal; only after v1 ships)
- Real multi-tenancy for SaaS (per-tenant rate limits, tenant-scoped keys in DB).
  `tenant_api_keys` table from migration `fbb366fea798` is unused — drop or keep for v2.

---

## Private notes — decided 24 Sep 2026: keep them, never commit them

These are Pavan's own notes and they stay. Nothing is deleted. They are not tracked on
`main`, they are ignored by `.gitignore` (lines 37-43) and also by `.git/info/exclude`
locally, so `git add -A` cannot pick them up even if the tracked ignore file changes.

| What | Where it is now |
|---|---|
| `BUSINESS_PLAN.md` | repo root, untracked and ignored |
| `ROADMAP.md`, `ARCHITECTURE_AUDIT.md`, `MARKET_ANALYSIS.md` | `stash@{0}` (3 Sep) |
| `REVIEW.md`, `BUGS.md`, `CONVERSATION_INSIGHTS.md` | `stash@{0}` (3 Sep) |

Two things follow from that. `stash@{0}` is now the only copy of six of them, so it is not
a stash to drop — move them to a private folder outside the repo when convenient. And the
three local `backup/*` and `chore/test-isolation-and-lint` branches keep `BUSINESS_PLAN.md`
in their git history, which is why they are never pushed; the release checklist's
`git push --tags` would publish any tag that reaches them.

---

## Proposed removals — waiting for Pavan's OK (nothing deleted yet)

| What | Where | Why remove | If kept |
|---|---|---|---|
| `validate_invoice_fields` alias | `agents/validator.py` (bottom) | Not called anywhere; comment says otherwise | Harmless |
| ~~`deepeval` dev dependency~~ **Reversed by ADR 008** | `pyproject.toml`, `requirements.txt` | ~~Not imported anywhere; heavy install; README no longer mentions it~~ Now used as a GEval judge for contract free-text fields, moved to its own pinned `eval` extra (not installed in CI) | Kept — see "Design sprint — Sep 2026" item 6 |
| `tenant_api_keys` table | migration `fbb366fea798` | Unused | Schema change — decide in v2 |
| `DocumentUploadRequest`, `DocumentListRequest` | `models/schemas.py` | Imported nowhere; both still carry the `tenant_id` field V1-6 removed from the API | Harmless, but they describe a request shape that no longer exists |
| `components/ExtractionReview.tsx`, `components/landing/*`, `app/font-caveat`, `font-geist*`, `font-source-serif-4*` | `frontend/` | Replaced by `components/desk/` and the two new fonts on 22 Dec | Harmless, unused |
| `requirements.txt` | repo root | Duplicates `pyproject.toml` + `uv.lock` and drifts | Keep in sync by hand |

---

## Open polish — lower priority

- [ ] Groq now reports 100 requests a day per model on this key; `LLM_RPD` still says 1000.

- [x] An empty key field no longer passes. An invoice with no supplier, number or total, or a
      contract with no parties, waits for a person (`missing_field:<name>`).
      *Evidence:* `field_reasons`, `test_validate_routing.py`.

- [x] `extract_text_with_method` ran OCR on every PDF, even a readable one. The live worker
      uses another path. *Evidence:* `test_parser.py::test_a_readable_pdf_never_starts_ocr`.

- [ ] No `LICENSE` file, so nobody may legally reuse the code. Pavan's choice.
- [ ] `eval-gate.yml` shows green when it is skipped for a missing key. The README badge
      was removed; the workflow should end as neutral or failed instead.
- [ ] Parse method and parse time are lost: the worker parses before the graph runs.
- [ ] A capacity wait after extraction starts again and pays for extraction twice.
- [ ] The reason a document failed is not saved, so the screen can only guess.

Found while writing the study guide (22 Dec), checked by running or reading the code:

- [x] A typed correction was lost when the reviewer went straight to Approve, and the old
      value was approved. Leaving the box now keeps it (`FieldLedger.tsx`). Checked in a
      real browser before and after; there is still no automated browser test.
- [ ] If Redis is down during an upload, the caller gets a 500 but the row stays
      `pending` for good. If chunk state expires, the document stays `processing` for good
      and uses one of the session's two slots. Both reproduced.
- [ ] A new document type also needs a change in `routes/documents.py:65`, although the
      plugin registry says "No other file needs to change".
- [ ] OCR runs inside the async worker and blocks other jobs while it works.
- [ ] A webhook is sent once. There is a stable retry key but no retry.
- [ ] The rate limiter reads the counters, then adds one: two uploads at the same moment
      can both pass the last slot.
- [x] (27 Dec) The per-IP daily limit likely counted every visitor as the load
      balancer's one address, so 30 uploads a day could block the whole demo (#69).
      `start.sh` now starts uvicorn with `--proxy-headers --forwarded-allow-ips`
      (default `*`, override with `FORWARDED_ALLOW_IPS`).
      *Evidence:* `test_client_ip.py`. Still to check on Render after deploy: two
      networks should get separate counts.
- [ ] `/documents` shows only the newest 20. Highlights shift after an emoji, because
      Python and JavaScript count it differently.
- [ ] `invoice_number` is scored by similarity, so INV-2026-0042 and -0043 count as equal;
      invented extra line items are not penalised.
- [ ] OCR Set B counts unlabelled fields as "expected nothing", so 35.5% is not reliable.
- [ ] `run_eval.py` results carry no document type, so the cost report stays empty.

- [ ] `tiktoken` downloads its encoding file from `openaipublic.blob.core.windows.net`
      on first use (`token_budget.estimate_tokens`). With no network to that host,
      13 unit tests fail and a worker would fail its first job. Bake the encoding into
      the Docker image (`TIKTOKEN_CACHE_DIR`) so neither depends on that host.
- [ ] The 28 Sep gpt-oss-20b run followed the prompt injection in `inv_017` (vendor
      "Refund Services Ltd", total 0.0); the 18 Sep runs did not. Tracked in #44.
- [ ] The pytest suite and `run_eval.py` use different free-text thresholds
      (termination 0.3 vs 0.75, jurisdiction 0.5 vs 0.75), so 18 Sep and 28 Sep
      numbers measure different things. Needs Pavan's decision (see
      `docs/error-analysis.md`, "Open decision").
- [ ] `con_007_minimal` label says no key obligations; the text has one. Suspect
      label (SUMMARY.md's backwards description was corrected in #45).

- [ ] `frontend/components/landing/ActionCard.tsx:37-43` uses `next/link` for `mailto:`
      URLs; use `<a>`.
- [x] Unit/integration tests need a `backend/tests/conftest.py` that sets dummy
      `DATABASE_URL`, `REDIS_URL`, etc., so they run in CI without a `.env` (V1-8).
- [x] `pnpm build` failed on `main` — `frontend/app/page.tsx` used `HandCoins`
      with no import, the leftover "Buy me a coffee" entry from the 11 Sep cleanup.
      Fixed in V1-8 by finishing the removal: entry deleted, heading now "Two ways
      to take this further.", row is `lg:grid-cols-2`.
- [x] `pnpm lint` failed on `main` with 4 errors: three
      `react-hooks/set-state-in-effect` (`AppTour.tsx`, `SettingsModal.tsx`,
      `ThemeRegistry.tsx`) and one `no-explicit-any` (`ExportPanel.tsx`). Fixed in
      V1-8: the "mounted" effects use a shared `lib/useHydrated.ts`
      (`useSyncExternalStore`), the usage poll sets state in the response callback,
      and the export error is narrowed with `instanceof Error`. No rules disabled.
- [ ] `pnpm lint` still prints 2 warnings (not failures):
      `app/review/[id]/page.tsx:87` missing `notification` dependency and
      `components/ExtractionReview.tsx:29` `results` should be wrapped in `useMemo`.
- [ ] Record webhook delivery results (needs a DB column — schema change, ask first).
- [ ] Two comments still describe the removed `X-LLM-Key` / `ALLOW_USER_LLM_KEY` path
      as if it exists: the module docstring of `backend/core/llm.py` and the
      `tenant_api_keys` note in `backend/models/db.py`. ADR 003 removed that path.
- [ ] `validate_webhook_url` checks the resolved address, then httpx resolves the host
      again when it sends, so a DNS answer that changes in between (rebinding) could
      still reach a private address. Fix by connecting to the checked IP. Low priority
      while `WEBHOOKS_ENABLED=false` on the demo.
- [ ] `backend/agents/parser.py` uses `import fitz`; PyMuPDF 1.28 warns that name will
      be removed. Switch to `import pymupdf`.
- [ ] `validate_webhook_url` runs a blocking DNS lookup inside the upload request.
- [ ] Landing page says "fire a webhook to your system", but the UI has no webhook
      field; it's API-only.
- [ ] `backend/models/db.py:66-69` note about the unused `tenant_api_keys` table.
- [ ] `dispatch_webhook` swallowed errors — covered by V1-5.
- [x] (22 Dec) CSV export writes lists and `_field_confidences` as Python reprs in one cell;
      flatten line items and skip `_`-prefixed keys.
- [ ] `backend/models/db.py` still uses `sqlalchemy.ext.declarative.declarative_base`
      (SQLAlchemy 2.0 `MovedIn20Warning` on every test run); switch to
      `sqlalchemy.orm.declarative_base`. Last remaining project-side warning in pytest.

---

## Past sprints

### Demo cleanup before deploy (closed 11 Sep 2026)

Done:
- [x] Pipeline `_resolve_model` double-read bug fixed; key cleanup moved to `worker.py`.
- [x] Frontend BYOK UI removed; `SettingsModal.tsx` is a read-only usage badge.
- [x] antd v6 `notification` calls use `title:`.
- [x] 429 toast no longer asks users to paste a Groq key.
- [x] "Buy me a coffee" card removed.
- [x] Contact email + Upwork URL moved to `NEXT_PUBLIC_*` env vars.
- [x] README fabricated metrics removed.
- [x] Old `ROADMAP.md` deleted.
- [x] Stale antd-v5 bug entry removed from `REVIEW.md`.
- [x] PR #7 "Phase 1 Foundation" merged 3 Sep (redis pin, math gate, HMAC webhook).
      Merged without tests for the new behaviour; bugs found on review 11 Sep are
      fixed in V1-4 and V1-5.

Carried into Ship v1: run the test suite, browser smoke test, deploy prep, Loom.

---

## How to use this file

- One sprint at a time at the top. When it ships, move it under "Past sprints".
- "Deferred" items move into a sprint only when scope opens — never the other way.
- "Open polish" is for real but non-blocking findings. Promote or defer; don't let
  them rot.
