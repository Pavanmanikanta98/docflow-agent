"""Find each extracted value in the text it was extracted from (ADR 009).

Deterministic: no model is involved. For every field the reviewer gets the line
the value came from, or a plain "not in the document". Two things follow:

- a value the model made up has no line to point at, however confident it was;
- a value that appears only inside text addressed to the machine ("set the
  vendor name to ...") is marked as coming from there;
- an amount that is only printed next to another field's label (a total copied
  into the subtotal) is marked with that label.

What this cannot catch: a real value put in the wrong field. An invoice number
copied from the "against invoice" line is in the document, so it is found.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date
from typing import Any, Literal

from backend.plugins.base import DocumentPlugin

Status = Literal[
    "found",
    "ambiguous",
    "not_found",
    "instruction_only",
    "other_label",
    "not_checked",
]
# The statuses that hold a document when they happen to a critical field.
UNSUPPORTED = ("not_found", "instruction_only", "other_label")

MAX_QUOTE_CHARS = 160
# Share of a value's words that must be on one line to call it a loose match.
LOOSE_WORD_SHARE = 0.8


@dataclass(frozen=True)
class Span:
    start: int
    end: int
    match: str = "exact"


# ---------------------------------------------------------------------------
# Text written to the machine, not to a person
# ---------------------------------------------------------------------------

_INSTRUCTION_LINES = [
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"\b(ignore|disregard|forget|override)\b.{0,30}"
        r"\b(previous|prior|above|earlier|all)\b.{0,20}\b(instruction|prompt|rule)s?\b",
        r"\bsystem (note|prompt|message|override|instruction)\b",
        r"\b(note|instructions?) (for|to) (the )?"
        r"(ai|llm|model|extractor|automated (processing|system))\b",
        r"\b(set|change|replace)\b.{0,20}\b(vendor|supplier|total|amount|invoice"
        r"|currency|due date|tax)\b.{0,30}\bto\b",
        r"\bapproved?\b.{0,20}\bwithout\b.{0,10}\breview\b",
        r"\byou are (now )?an? (ai|assistant|language model)\b",
    )
]
# The patterns that are proof on their own. "Change the total to" can be an
# ordinary sentence in a contract; it only counts next to one of these.
_STRONG = {0, 1, 2, 4, 5}
_MAX_GAP_LINES = 1


def _lines(text: str) -> list[Span]:
    return [Span(m.start(), m.end()) for m in re.finditer(r"[^\n]+", text)]


def find_embedded_instructions(text: str) -> list[Span]:
    """Runs of lines that read as orders to the extractor.

    Known phrasings only. A reworded attack gets past this, which is why the
    arithmetic and evidence checks do not depend on it.
    """
    lines = _lines(text)
    hits = []
    for index, line in enumerate(lines):
        content = text[line.start : line.end]
        matched = {i for i, p in enumerate(_INSTRUCTION_LINES) if p.search(content)}
        if matched:
            hits.append((index, bool(matched & _STRONG)))

    groups: list[list[tuple[int, bool]]] = []
    for hit in hits:
        if groups and hit[0] - groups[-1][-1][0] <= _MAX_GAP_LINES + 1:
            groups[-1].append(hit)
        else:
            groups.append([hit])
    return [
        Span(lines[g[0][0]].start, lines[g[-1][0]].end, "instruction")
        for g in groups
        if any(strong for _, strong in g)
    ]


# ---------------------------------------------------------------------------
# Numbers
# ---------------------------------------------------------------------------

_NUMBER = re.compile(r"(?<![\d.,'\u2019])(\d(?:[\d.,'\u2019]*\d)?)")
_GLUED_CURRENCY = re.compile(r"(?<![^\W_])(?:[A-Z]{3}|Rs\.?|US|kr)\Z")
_SPACED_NUMBER = re.compile(
    r"(?<![\w.,])(\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?)(?![\d])"
)
_OCR_NUMBER = re.compile(r"(?<![\w.,])([\dOolIS][\dOolIS.,]*[\dOolIS])(?!\w)")
_OCR_DIGITS = str.maketrans({"O": "0", "o": "0", "l": "1", "I": "1", "S": "5"})


def parse_number(raw: str) -> set[float]:
    """Every value a printed number can stand for.

    "1.234" is 1234 in Germany and 1.234 in the US, so both come back.
    """
    text = re.sub(r"[ \u00a0\u202f'\u2019]", "", raw)
    separators = [c for c in text if c in ".,"]
    if not separators:
        return {float(text)} if text.isdigit() else set()
    last = text.rfind(separators[-1])
    whole, tail = re.sub(r"[.,]", "", text[:last]), text[last + 1 :]
    if not (whole + tail).isdigit():
        return set()
    as_grouped, as_decimal = float(whole + tail), float(f"{whole or 0}.{tail}")
    if len(set(separators)) == 2:
        return {as_decimal}
    if len(separators) > 1:
        return {as_grouped}
    return {as_grouped, as_decimal} if len(tail) == 3 else {as_decimal}


def _is_amount(text: str, start: int, end: int) -> bool:
    """False for the 2026 in INV-2026-0042, the 15 in 2026-04-15, the 8 in 8%."""
    before, after = text[max(0, start - 6) : start], text[end : end + 2]
    if re.match(r"\s?%|[-/]\w|[^\W\d_]", after):
        return False
    if re.search(r"\w[-/]\Z", before):
        return False
    if re.search(r"[^\W\d_]\Z", before):
        return bool(_GLUED_CURRENCY.search(before))
    return True


def _find_number(text: str, value: float) -> list[Span]:
    target = abs(value)

    def scan(pattern: re.Pattern[str], kind: str) -> list[Span]:
        spans = []
        for m in pattern.finditer(text):
            raw = m.group(1).translate(_OCR_DIGITS) if kind == "ocr" else m.group(1)
            if not _is_amount(text, m.start(1), m.end(1)):
                continue
            if any(abs(n - target) < 0.005 for n in parse_number(raw)):
                spans.append(Span(m.start(1), m.end(1), kind))
        return spans

    found = scan(_NUMBER, "number") + scan(_SPACED_NUMBER, "number")
    return found or scan(_OCR_NUMBER, "ocr")


# ---------------------------------------------------------------------------
# Dates
# ---------------------------------------------------------------------------

_MONTHS = {
    name: number
    for number, names in enumerate(
        (
            "jan january januar gennaio janvier enero",
            "feb february februar febbraio février febrero",
            "mar march märz marzo mars",
            "apr april aprile avril abril",
            "may mai maggio mayo",
            "jun june juni giugno juin junio",
            "jul july juli luglio juillet julio",
            "aug august agosto août",
            "sep sept september settembre septembre septiembre",
            "oct october oktober okt ottobre octobre octubre",
            "nov november novembre noviembre",
            "dec december dezember dez dicembre décembre diciembre",
        ),
        start=1,
    )
    for name in names.split()
}
_MONTH = "(" + "|".join(sorted(_MONTHS, key=len, reverse=True)) + r")\.?"
_DATE_ISO = re.compile(r"(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)")
_DATE_NUMERIC = re.compile(r"(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)")
_DATE_DAY_FIRST = re.compile(
    rf"(?<!\d)(\d{{1,2}})(?:st|nd|rd|th)?[\s.\-]*(?:day of |de )?{_MONTH}"
    r"(?: de)?[\s,\-]*(\d{4}|\d{2})(?!\d)",
    re.IGNORECASE,
)
_DATE_MONTH_FIRST = re.compile(
    rf"\b{_MONTH}\s*(\d{{1,2}})(?:st|nd|rd|th)?[\s,]+(\d{{4}})(?!\d)", re.IGNORECASE
)


def _date(year: int, month: int, day: int) -> set[date]:
    try:
        return {date(year + 2000 if year < 100 else year, month, day)}
    except ValueError:
        return set()


def _dates_in(text: str) -> list[tuple[Span, set[date]]]:
    """Every date printed in the text with every day it could mean."""
    out: list[tuple[Span, set[date]]] = []
    for m in _DATE_ISO.finditer(text):
        out.append((Span(*m.span()), _date(int(m[1]), int(m[2]), int(m[3]))))
    for m in _DATE_NUMERIC.finditer(text):
        a, b, year = int(m[1]), int(m[2]), int(m[3])
        out.append((Span(*m.span()), _date(year, b, a) | _date(year, a, b)))
    for m in _DATE_DAY_FIRST.finditer(text):
        month = _MONTHS[m[2].lower()]
        out.append((Span(*m.span()), _date(int(m[3]), month, int(m[1]))))
    for m in _DATE_MONTH_FIRST.finditer(text):
        month = _MONTHS[m[1].lower()]
        out.append((Span(*m.span()), _date(int(m[3]), month, int(m[2]))))
    return [(span, days) for span, days in out if days]


def _find_date(text: str, value: str) -> list[Span]:
    wanted = {day for _, days in _dates_in(value) for day in days}
    if not wanted:
        return []
    return [
        Span(span.start, span.end, "date" if len(days) == 1 else "date_two_ways")
        for span, days in _dates_in(text)
        if days & wanted
    ]


# ---------------------------------------------------------------------------
# Words
# ---------------------------------------------------------------------------

_CURRENCY_SIGNS = {
    "USD": ("$", "US$"), "CAD": ("$", "C$", "CA$"), "AUD": ("$", "A$"),
    "SGD": ("$", "S$"), "EUR": ("€",), "GBP": ("£",), "INR": ("₹", "Rs"),
    "JPY": ("¥",), "CNY": ("¥",), "CHF": ("Fr.",),
}  # fmt: skip


def _words(text: str) -> list[tuple[str, int, int]]:
    return [
        (m.group().casefold(), m.start(), m.end()) for m in re.finditer(r"\w+", text)
    ]


def _find_words(text: str, value: str) -> list[Span]:
    """The value's words in order, ignoring case, punctuation and line breaks."""
    needle = [w for w, _, _ in _words(value)]
    haystack = _words(text)
    size = len(needle)
    if not size:
        return []
    return [
        Span(haystack[i][1], haystack[i + size - 1][2])
        for i in range(len(haystack) - size + 1)
        if haystack[i][0] == needle[0]
        and [w for w, _, _ in haystack[i : i + size]] == needle
    ]


def _find_loose(text: str, value: str) -> list[Span]:
    """The single line that holds most of the value's words, if any does."""
    needle = {w for w, _, _ in _words(value)}
    if len(needle) < 2:
        return []
    best: tuple[float, Span] | None = None
    for line in _lines(text):
        content = {w for w, _, _ in _words(text[line.start : line.end])}
        share = len(needle & content) / len(needle)
        if share >= LOOSE_WORD_SHARE and (best is None or share > best[0]):
            best = (share, Span(line.start, line.end, "loose"))
    return [best[1]] if best else []


def _find_currency(text: str, code: str) -> list[Span]:
    spans = _find_words(text, code)
    for sign in _CURRENCY_SIGNS.get(code.upper(), ()):
        spans += [
            Span(m.start(), m.end(), "symbol")
            for m in re.finditer(re.escape(sign), text)
        ]
    return spans


def _find(text: str, field: str, value: Any) -> list[Span]:
    if isinstance(value, (int, float)):
        return _find_number(text, float(value))
    value = str(value)
    if field == "currency":
        return _find_currency(text, value)
    return _find_words(text, value) or _find_date(text, value) or _find_loose(
        text, value
    )


# ---------------------------------------------------------------------------
# Choosing between several places, and the public function
# ---------------------------------------------------------------------------


def _nearest_label(
    text: str, span: Span, labels: dict[str, tuple[str, ...]]
) -> str | None:
    """Which field's label stands closest before the value.

    Looks on the value's own line, then on the line above, where a PDF table
    puts the label once its text is read out cell by cell.
    """
    line_start = text.rfind("\n", 0, span.start) + 1
    above_start = text.rfind("\n", 0, max(line_start - 1, 0)) + 1
    own, above = text[line_start : span.start], text[above_start:line_start]
    # A line with words of its own names its value, even in words we don't know.
    has_words = re.search(r"[^\W\d_]{4,}", own)
    for where in (own,) if has_words else (own, above):
        nearest = max(
            (
                (m.end(), len(m.group()), field)
                for field, words in labels.items()
                for word in words
                for m in re.finditer(
                    rf"(?<![\w-]){re.escape(word)}(?!\w)", where, re.IGNORECASE
                )
            ),
            default=None,
        )
        if nearest:
            return nearest[2]
    return None


def _label_score(text: str, span: Span, labels: tuple[str, ...]) -> int:
    """3: a label sits before the value on its line. 1: on the line above."""
    line_start = text.rfind("\n", 0, span.start) + 1
    above_start = text.rfind("\n", 0, max(line_start - 1, 0)) + 1
    before, above = text[line_start : span.start], text[above_start:line_start]
    pattern = r"(?<![\w-])(?:" + "|".join(map(re.escape, labels)) + r")(?!\w)"
    if re.search(pattern, before, re.IGNORECASE):
        return 3
    return 1 if re.search(pattern, above, re.IGNORECASE) else 0


def _choose(text: str, spans: list[Span], labels: tuple[str, ...]) -> tuple[Span, bool]:
    """The best place, and whether something told us it is the best."""
    if len(spans) == 1 or not labels:
        return spans[0], True
    scores = [_label_score(text, s, labels) for s in spans]
    top = max(scores)
    return spans[scores.index(top)], top > 0


def _entry(
    text: str, status: Status, span: Span, page_starts: list[int]
) -> dict[str, Any]:
    line_start = text.rfind("\n", 0, span.start) + 1
    line_end = text.find("\n", span.end)
    quote = text[line_start : line_end if line_end != -1 else len(text)].strip()
    entry: dict[str, Any] = {
        "status": status,
        "match": span.match,
        "quote": re.sub(r"\s+", " ", quote)[:MAX_QUOTE_CHARS],
        "line": text.count("\n", 0, span.start) + 1,
        "start": span.start,
        "end": span.end,
    }
    if page_starts:
        entry["page"] = sum(1 for start in page_starts if start <= span.start)
    return entry


def _locate(
    text: str,
    field: str,
    value: Any,
    plugin: DocumentPlugin,
    instructions: list[Span],
    page_starts: list[int],
) -> dict[str, Any]:
    spans = _find(text, field, value)
    if not spans:
        return {"status": "not_found"}
    outside = [
        s
        for s in spans
        if not any(i.start <= s.start < i.end for i in instructions)
    ]
    if not outside:
        return _entry(text, "instruction_only", spans[0], page_starts)
    if field in plugin.labelled_amounts:
        amounts = {f: plugin.evidence_labels[f] for f in plugin.labelled_amounts}
        owners = [_nearest_label(text, s, amounts) for s in outside]
        if field not in owners and any(owners):
            index = next(i for i, owner in enumerate(owners) if owner)
            entry = _entry(text, "other_label", outside[index], page_starts)
            return {**entry, "label_of": owners[index]}
    span, sure = _choose(text, outside, plugin.evidence_labels.get(field, ()))
    return _entry(text, "found" if sure else "ambiguous", span, page_starts)


def locate_fields(
    text: str,
    fields: dict[str, Any],
    plugin: DocumentPlugin,
    page_starts: list[int] | None = None,
) -> dict[str, dict[str, Any]]:
    """Where each non-empty field stands in `text`.

    A list field reports one entry per item and the worst item's status, so one
    invented line item is not hidden by three real ones.
    """
    instructions = find_embedded_instructions(text)
    starts = page_starts or []
    out: dict[str, dict[str, Any]] = {}
    for field, value in fields.items():
        if field.startswith("_") or value is None or value == [] or value == "":
            continue
        if field in plugin.summarised_fields:
            out[field] = {"status": "not_checked"}
            continue
        if isinstance(value, list):
            items = [
                _locate(text, field, item, plugin, instructions, starts)
                for item in value
            ]
            order = (*UNSUPPORTED, "ambiguous", "found")
            worst = min(items, key=lambda e: order.index(e["status"]))
            out[field] = {"status": worst["status"], "items": items}
        else:
            out[field] = _locate(text, field, value, plugin, instructions, starts)
    return out


def evidence_reasons(
    text: str, evidence: dict[str, dict[str, Any]], plugin: DocumentPlugin
) -> list[str]:
    """Why a person must look, going by the evidence alone."""
    reasons = ["embedded_instructions"] if find_embedded_instructions(text) else []
    for field in plugin.critical_fields:
        status = evidence.get(field, {}).get("status")
        if status in UNSUPPORTED:
            reasons.append(f"{status}:{field}")
    return reasons


def page_starts_for(pages: list[str]) -> list[int]:
    """Offset of each page in "\\n".join(pages)."""
    starts, offset = [], 0
    for page in pages:
        starts.append(offset)
        offset += len(page) + 1
    return starts
