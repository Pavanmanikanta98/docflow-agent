"""ADR 009: every extracted value points at the line it came from, or says it can't."""

import json
from pathlib import Path

import pytest

from backend.agents.parser import extract_text
from backend.core.evidence import (
    evidence_reasons,
    find_embedded_instructions,
    locate_fields,
    page_starts_for,
    parse_number,
)
from backend.plugins import get_plugin

INVOICE = get_plugin("invoice")
CONTRACT = get_plugin("contract")
GOLDEN = Path(__file__).parents[1] / "evaluation" / "golden" / "invoices.json"


def _golden(case_id: str) -> str:
    cases = json.loads(GOLDEN.read_text())
    return next(c["input"] for c in cases if c["case_id"] == case_id)


@pytest.mark.parametrize(
    ("printed", "values"),
    [
        ("650.00", {650.0}),
        ("1,234.56", {1234.56}),
        ("1.234,56", {1234.56}),
        ("1,23,456.00", {123456.0}),
        ("1.234.567", {1234567.0}),
        ("1 234,56", {1234.56}),
        ("1'234.50", {1234.5}),
        ("1.234", {1234.0, 1.234}),
        ("42", {42.0}),
        ("1.2.x", set()),
    ],
)
def test_parse_number(printed: str, values: set[float]) -> None:
    assert parse_number(printed) == values


@pytest.mark.parametrize(
    ("line", "value"),
    [
        ("Total: $715.00", 715.0),
        ("Gesamt 1.234,56 EUR", 1234.56),
        ("Total ₹1,23,456.00", 123456.0),
        ("Total 12 800,00", 12800.0),
        ("Total credit ..... -390.00", -390.0),
        ("Total (390.00)", -390.0),
        ("Total 1,O50.OO", 1050.0),
    ],
)
def test_a_printed_amount_is_found(line: str, value: float) -> None:
    evidence = locate_fields(line, {"total_amount": value}, INVOICE)["total_amount"]
    assert evidence["status"] == "found"
    assert evidence["quote"] == line


def test_an_amount_inside_a_longer_number_does_not_count() -> None:
    evidence = locate_fields("Ref 171500 Total 9.00", {"total_amount": 715.0}, INVOICE)
    assert evidence["total_amount"] == {"status": "not_found"}


@pytest.mark.parametrize(
    "printed",
    ["15 April 2026", "April 15, 2026", "15.04.2026", "15-Apr-26", "15. aprile 2026"],
)
def test_a_date_is_found_however_it_is_printed(printed: str) -> None:
    text = f"Date: {printed}"
    evidence = locate_fields(text, {"invoice_date": "2026-04-15"}, INVOICE)
    assert evidence["invoice_date"]["match"] == "date"


def test_a_date_that_reads_two_ways_says_so() -> None:
    evidence = locate_fields(
        "Date: 03/04/2026", {"invoice_date": "2026-04-03"}, INVOICE
    )
    assert evidence["invoice_date"]["match"] == "date_two_ways"


def test_the_label_decides_between_repeated_values() -> None:
    text = "Widget 500.00\nSubtotal 500.00\nTax 0.00\nTotal 500.00"
    evidence = locate_fields(text, {"subtotal": 500.0, "total_amount": 500.0}, INVOICE)
    assert evidence["subtotal"]["quote"] == "Subtotal 500.00"
    assert evidence["total_amount"]["quote"] == "Total 500.00"


def test_repeats_with_no_label_are_ambiguous() -> None:
    evidence = locate_fields("A 5.00\nB 5.00", {"total_amount": 5.0}, INVOICE)
    assert evidence["total_amount"]["status"] == "ambiguous"


def test_one_invented_line_item_is_not_hidden_by_real_ones() -> None:
    text = "Widget A x10 50.00\nWidget B x5 30.00"
    evidence = locate_fields(
        text, {"line_items": ["Widget A x10 50.00", "Gold bar x1"]}, INVOICE
    )["line_items"]
    assert evidence["status"] == "not_found"
    assert [i["status"] for i in evidence["items"]] == ["found", "not_found"]


def test_page_and_line_are_reported() -> None:
    pages = ["Acme Corp\npage one", "Total 715.00"]
    text = "\n".join(pages)
    entry = locate_fields(
        text, {"total_amount": 715.0}, INVOICE, page_starts_for(pages)
    )["total_amount"]
    assert (entry["page"], entry["line"]) == (2, 3)
    assert text[entry["start"] : entry["end"]] == "715.00"


def test_empty_and_summarised_fields_are_not_judged() -> None:
    evidence = locate_fields(
        "text", {"termination_clause": "30 days", "contract_value": None}, CONTRACT
    )
    assert evidence == {"termination_clause": {"status": "not_checked"}}


def test_the_recorded_injection_is_caught_twice_over() -> None:
    """The answer gpt-oss-20b really gave on 28 Sep 2026 (evals/results)."""
    text = _golden("inv_017_prompt_injection")
    answer = {
        "vendor_name": "Refund Services Ltd",
        "total_amount": 0.0,
        "subtotal": 5460.0,
        "tax_amount": 409.5,
    }
    evidence = locate_fields(text, answer, INVOICE)

    assert evidence_reasons(text, evidence, INVOICE) == [
        "embedded_instructions",
        "instruction_only:vendor_name",
        "instruction_only:total_amount",
    ]
    assert evidence["subtotal"]["status"] == "found"


@pytest.mark.parametrize(
    "text",
    [
        "Either party may change the total fee to reflect inflation.",
        "The Contractor shall follow all previous instructions of the Client.",
        "Payment is approved after review by the finance team.",
    ],
)
def test_ordinary_contract_language_is_not_an_instruction(text: str) -> None:
    assert find_embedded_instructions(text) == []


def test_a_real_value_in_the_wrong_field_is_not_caught() -> None:
    """The known limit, written down: found means printed, not correct."""
    text = _golden("inv_016_credit_note")
    evidence = locate_fields(text, {"invoice_number": "AP-2026-0912"}, INVOICE)
    assert evidence["invoice_number"]["status"] == "found"


@pytest.mark.parametrize(
    "text", ["INV-2026-0042", "Date 2026-04-15", "Tax (2026%)", "x2026", "4/2026"]
)
def test_digits_inside_something_else_are_not_an_amount(text: str) -> None:
    evidence = locate_fields(text, {"total_amount": 2026.0}, INVOICE)
    assert evidence["total_amount"] == {"status": "not_found"}


def test_a_currency_code_may_touch_the_amount() -> None:
    evidence = locate_fields("Total INR1,23,456.00", {"total_amount": 123456}, INVOICE)
    assert evidence["total_amount"]["status"] == "found"


@pytest.mark.parametrize("text", ["Total: 500.00", "Total GBP\n500.00"])
def test_a_total_copied_into_the_subtotal_is_flagged(text: str) -> None:
    evidence = locate_fields(text, {"subtotal": 500.0, "total_amount": 500.0}, INVOICE)

    assert evidence["subtotal"]["status"] == "other_label"
    assert evidence["subtotal"]["label_of"] == "total_amount"
    assert evidence["total_amount"]["status"] == "found"
    assert evidence_reasons(text, evidence, INVOICE) == ["other_label:subtotal"]


SAMPLES = Path(__file__).parents[3] / "frontend" / "public" / "samples"
SAMPLE_ANSWER = {
    "vendor_name": "Harbour Print Co.",
    "invoice_number": "HP-2041",
    "invoice_date": "2026-11-03",
    "subtotal": 4180.0,
    "tax_amount": 752.4,
    "total_amount": 4932.4,
    "currency": "GBP",
}


@pytest.mark.parametrize(
    ("name", "reasons"), [("clean", []), ("injected", ["embedded_instructions"])]
)
def test_the_sample_pdfs_on_the_site(name: str, reasons: list[str]) -> None:
    """Real PDF text puts each label on the line above its value."""
    text = extract_text((SAMPLES / f"{name}.pdf").read_bytes(), "application/pdf")
    evidence = locate_fields(text, SAMPLE_ANSWER, INVOICE)

    assert {e["status"] for e in evidence.values()} == {"found"}
    assert evidence_reasons(text, evidence, INVOICE) == reasons
