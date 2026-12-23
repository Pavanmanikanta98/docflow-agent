# How DocFlow is measured

32 hand-labelled documents: 18 invoices and 14 contracts. 12 of them are built to trick the
model. I wrote them, and used them while building, so real documents may score lower.

Numbers must match within 0.01, dates must be the same day, names must be close. A value the
document never states counts as wrong.

## Three models, 22 Dec 2026

One run each. Files: `evals/results/2026-12-22-*.json`.

| | gpt-oss-20b (default) | gpt-oss-120b | Qwen 3.8 27B |
|---|---|---|---|
| Fields correct | 253/274 (92%) | 257/274 (94%) | 215/274 (78%) |
| Time to extract, middle value | 6.8 s | 6.9 s | 12.5 s |
| Extraction cost, 1,000 documents | $0.16 | $0.30 | no price on file |

Times include waiting for the free tier. Cost is list price for the extraction call only; the
checking call is extra.

**What went wrong, and what caught it**

- **The default model obeyed a hidden instruction** in one invoice (supplier "Refund Services
  Ltd", total 0). Four code checks object to that answer.
- **Qwen got a key value wrong or left it empty in 8 documents.** The code checks held 4 of
  them. They hold 6 since an empty key field started to count.
- **Two still get past the code checks:** a supplier name with extra words, and a credit note
  with its minus sign dropped.
- **Most other misses are contract wording.** A correct answer in different words fails the
  strict text match.

## Other results

| What | Result | File in `evals/results/` |
|---|---|---|
| Correct values the evidence check can find | 213 of 219 | `2026-12-22-evidence.json` |
| Wrong values it flags | **2 of 13** | `2026-12-22-evidence.json` |
| Real photographed receipts (50) | **35.5%** | `2026-09-26-ocr-openai-gpt-oss-20b.json` |
| Damaged scans, before the damage (20) | 86.25% | `2026-09-26-ocr-openai-gpt-oss-20b.json` |
| Contract wording, scored by a second model | 0.993 and 0.946 out of 1 | `2026-09-26-judge-openai-gpt-oss-20b.json` |
| September runs, older scorers | 90% to 97% | `SUMMARY.md` and the 28-29 Sep files |

The evidence check knows a value is **printed**, not that it is the **right** one. That is why
it misses most wrong values and a person still reviews. September numbers used other scoring
rules, so don't compare them with December.

## Not measured yet

- Three runs per document, which the [merge gate](../evals/thresholds.toml) asks for.
- How often the scoring model agrees with a person.
- The full cost of one document.
- Accuracy on documents I did not write, or in languages other than English. The set has one
  German and one Italian invoice.

## Limits worth knowing

- Groq's free tier allows 8,000 tokens a minute. On 22 Dec it also reported 100 requests a day
  for each model. `LLM_RPD` defaults to 1000, so set it to match your account.
- The free host sleeps after 15 minutes. The first visit can take about a minute.

## Run it

```bash
uv run python -m backend.tests.evaluation.run_eval --model openai/gpt-oss-20b
```

```bash
uv run python -m backend.tests.evaluation.run_evidence_eval
```

The first calls a real model. The second is free.

More: [every wrong answer from September](error-analysis.md) ·
[the scoring model](deepeval.md) · [decisions](../ARCHITECTURE_DECISIONS.md)
