"""Research-only A/B probe of the pykrx direct KRX adjusted flag.

Queries the same 15 codes with adjusted=True and adjusted=False through the
direct KRX backend. It does not use the public Naver-backed stock wrapper,
does not write to any database, and does not calculate FVG signals/results.
"""
import argparse
import contextlib
import hashlib
import inspect
import io
import json
import os
import time
import unittest
from collections import Counter
from datetime import date, datetime, timezone
from importlib.metadata import version
from pathlib import Path

from research_fvg_direct_krx_repair import verify_backend
from research_fvg_krx_supplement import FIELDS, digest, need, normalize

START, END = "2023-12-01", "2026-11-27"
CODES = [
    "000100", "003670", "006400", "006800", "009830",
    "010120", "011790", "012450", "018880", "034220",
    "068270", "086280", "128940", "207940", "278470",
]
assert len(CODES) == 15 and CODES == sorted(set(CODES))
TASKS = tuple((code, adjusted) for code in CODES for adjusted in (True, False))
assert len(TASKS) == 30


def stamp(day):
    return day.replace("-", "")


def parse_frame(df, code):
    need(set(FIELDS) <= set(df.columns) and df.index.is_unique, "FRAME")
    days = [x.strftime("%Y-%m-%d") for x in df.index]
    need(
        bool(days)
        and days == sorted(set(days))
        and all(START <= day <= END and date.fromisoformat(day).weekday() < 5 for day in days),
        "DATES",
    )
    rows = []
    for day, (_, row) in zip(days, df.iterrows()):
        base = {"code": code, "date": day}
        try:
            rows.append({**base, **normalize(row)})
        except (ValueError, OverflowError, TypeError):
            observed = {value: str(row[key]) for key, value in FIELDS.items()}
            if "거래대금" in row:
                observed["amount"] = str(row["거래대금"])
            rows.append({**base, "status": "INVALID_PROVIDER_ROW", "provider_fields": observed})
    return rows


def frame_meta(frame):
    meta = {}
    try:
        meta["frame_columns"] = [str(column) for column in frame.columns]
    except Exception:
        pass
    try:
        meta["frame_shape"] = list(frame.shape)
    except Exception:
        pass
    try:
        meta["frame_index_unique"] = bool(frame.index.is_unique)
    except Exception:
        pass
    return meta


def require_auth(env, session_check):
    need(bool(env.get("KRX_ID")) and bool(env.get("KRX_PW")), "KRX_CREDENTIALS_MISSING")
    need(session_check() is not None, "KRX_AUTH_SESSION_UNAVAILABLE")


def safe_error(exc):
    # Never persist provider response bodies, URLs, credentials or cookies.
    if isinstance(exc, json.JSONDecodeError) or type(exc).__name__ == "JSONDecodeError":
        return "KRX_RESPONSE_NOT_JSON"
    if isinstance(exc, ValueError) and str(exc) in {"FRAME", "DATES", "ADJ_STK_PRC_REQUEST_NOT_CAPTURED"}:
        return str(exc)
    return "PROVIDER_ERROR_REDACTED"


def instrument_post_read(original_read, trace):
    """Apply the KRX UI checkbox semantics and record only safe request/JSON metadata."""
    def traced(self, **params):
        if "adjStkPrc" not in params:
            return original_read(self, **params)

        # KRX's individual-price-trend screen sends the checkbox only when
        # adjusted prices are selected. pykrx 1.2.9 sends adjStkPrc=2 but
        # omits this checkbox, so the radio value alone is not a complete
        # reproduction of the UI request.
        if str(params.get("adjStkPrc")) == "2":
            params["adjStkPrc_check"] = "Y"
        elif str(params.get("adjStkPrc")) == "1":
            params.pop("adjStkPrc_check", None)

        entry = {
            "bld": params.get("bld"),
            "adjStkPrc": params.get("adjStkPrc"),
            "adjStkPrc_check": params.get("adjStkPrc_check"),
            "isuCd": params.get("isuCd"),
            "strtDd": params.get("strtDd"),
            "endDd": params.get("endDd"),
        }
        try:
            response = original_read(self, **params)
            body = getattr(response, "content", b"")
            headers = getattr(response, "headers", {})
            entry.update(
                http_status=getattr(response, "status_code", None),
                content_type=headers.get("Content-Type") if hasattr(headers, "get") else None,
                response_bytes=len(body) if body is not None else None,
                response_sha256=hashlib.sha256(body).hexdigest() if isinstance(body, bytes) else None,
            )

            # Do not retain the response body. A canonical JSON digest and
            # per-field digests reveal whether differences are in the data
            # payload or only in transport/outer-response metadata.
            try:
                payload = response.json()
                output = payload.get("output") if isinstance(payload, dict) else None
                if isinstance(output, list):
                    rows = [row for row in output if isinstance(row, dict)]
                    keys = sorted({key for row in rows for key in row})
                    entry.update(
                        response_json_status="OK",
                        response_json_top_keys=sorted(payload.keys()),
                        output_rows=len(output),
                        output_keys=keys,
                        output_sha256=digest(output),
                        output_field_sha256={
                            key: digest([row.get(key) for row in rows])
                            for key in keys
                        },
                    )
                else:
                    entry.update(
                        response_json_status="OUTPUT_NOT_LIST",
                        response_json_top_keys=sorted(payload.keys()) if isinstance(payload, dict) else [],
                    )
            except Exception as exc:
                entry["response_json_status"] = type(exc).__name__
            return response
        except Exception as exc:
            entry["error_type"] = type(exc).__name__
            raise
        finally:
            trace.append(entry)
    return traced


def capture_raw_call(original, code, adjusted):
    """Call the unwrapped KRX function so pykrx's empty-frame decorator cannot hide its exception."""
    stdout, stderr = io.StringIO(), io.StringIO()
    frame = None
    try:
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            frame = original(stamp(START), stamp(END), code, adjusted=adjusted)
        rows = parse_frame(frame, code)
        counts = dict(Counter(row["status"] for row in rows))
        return {
            "status": "CAPTURED_REVIEW_REQUIRED" if counts.get("INVALID_PROVIDER_ROW") else "CAPTURED",
            "rows": rows,
            "rows_sha256": digest(rows),
            "status_counts": counts,
            **frame_meta(frame),
            "backend_stdout_present": bool(stdout.getvalue()),
            "backend_stderr_present": bool(stderr.getvalue()),
        }
    except Exception as exc:
        return {
            "status": "SOURCE_UNAVAILABLE",
            "error_type": type(exc).__name__,
            "error_message": safe_error(exc),
            "rows": [],
            "rows_sha256": digest([]),
            "status_counts": {},
            **(frame_meta(frame) if frame is not None else {}),
            "backend_stdout_present": bool(stdout.getvalue()),
            "backend_stderr_present": bool(stderr.getvalue()),
        }


def collect(backend, public_wrapper, pause=time.sleep):
    original, backend_source = verify_backend(backend)
    callable_source = inspect.getsource(backend)
    public_source = inspect.getsource(public_wrapper)
    from pykrx.website.comm.webio import Post

    request_trace = []
    original_post_read = Post.read
    Post.read = instrument_post_read(original_post_read, request_trace)
    blocks = []
    try:
        for code, adjusted in TASKS:
            trace_start = len(request_trace)
            block = {
                "code": code,
                "kind": "DIRECT_ADJUSTED_FLAG_TRUE" if adjusted else "DIRECT_ADJUSTED_FLAG_FALSE",
                "start": START,
                "end": END,
                "adjusted": adjusted,
                "adjStkPrc_expected": 2 if adjusted else 1,
                "adjStkPrc_check_expected": "Y" if adjusted else None,
                "request_form_strategy": "KRX_UI_CHECKBOX_ON" if adjusted else "KRX_UI_CHECKBOX_OMITTED",
                "backend_invocation": "UNWRAPPED_DIRECT_KRX",
            }
            try:
                pause(1.2)
                block.update(capture_raw_call(original, code, adjusted))
                block["http_requests"] = request_trace[trace_start:]
                expected = 2 if adjusted else 1
                expected_check = "Y" if adjusted else None
                observed = [
                    (item.get("adjStkPrc"), item.get("adjStkPrc_check"))
                    for item in block["http_requests"]
                ]
                block["request_flag_verified"] = bool(observed) and all(
                    str(flag) == str(expected) and check == expected_check
                    for flag, check in observed
                )
                need(block["request_flag_verified"], "ADJ_STK_PRC_REQUEST_NOT_CAPTURED")
            except Exception as exc:
                block["http_requests"] = request_trace[trace_start:]
                block["request_flag_verified"] = False
                block.update(
                    status="PROBE_INTERNAL_ERROR",
                    error_type=type(exc).__name__,
                    error_message=safe_error(exc),
                    rows=[],
                    rows_sha256=digest([]),
                    status_counts={},
                )
            blocks.append(block)
    finally:
        Post.read = original_post_read

    return {
        "schema": "BLUE_FVG_KRX_ADJUSTMENT_FLAG_PROBE_V3",
        "request_form_strategy": "adjusted=True sends adjStkPrc_check=Y plus adjStkPrc=2; adjusted=False sends adjStkPrc=1 with the checkbox omitted",
        "http_request_adjStkPrc_check_counts": dict(
            Counter("Y" if x.get("adjStkPrc_check") == "Y" else "OMITTED" for x in request_trace)
        ),
        "provider": "PYKRX_DIRECT_KRX_BACKEND",
        "pykrx_version": version("pykrx"),
        "probe_codes": CODES,
        "probe_codes_sha256": digest(CODES),
        "backend_module": original.__module__,
        "backend_source": backend_source,
        "backend_source_sha256": hashlib.sha256(backend_source.encode()).hexdigest(),
        "backend_callable_module": backend.__module__,
        "backend_callable_source": callable_source,
        "backend_callable_source_sha256": hashlib.sha256(callable_source.encode()).hexdigest(),
        "public_wrapper_source": public_source,
        "public_wrapper_source_sha256": hashlib.sha256(public_source.encode()).hexdigest(),
        "backend_invocation": "UNWRAPPED_DIRECT_KRX",
        "blocks": blocks,
        "blocks_sha256": digest(blocks),
        "http_request_count": len(request_trace),
        "http_request_adjStkPrc_counts": dict(Counter(str(x.get("adjStkPrc")) for x in request_trace)),
        "http_request_trace_sha256": digest(request_trace),
        "tasks": len(TASKS),
        "writes": 0,
        "captured_utc": datetime.now(timezone.utc).isoformat(),
        "limitations": [
            "This is a fixed 15-code flag probe, not a full-universe adjusted-price certification.",
            "KIS adjusted data is a comparison series only; point-in-time adjustment and independent corporate-action validation remain uncertified.",
            "No database writes, signal generation, or FVG performance calculation.",
            "The raw KRX callable is invoked without pykrx dataframe_empty_handler; exception class and sanitized category are retained, never raw provider output or response bodies.",
            "Runtime KRX POST trace stores only safe form fields, HTTP metadata, response hashes, JSON output keys and per-field hashes; no response body, headers or credentials are stored.",
            "This probe adds the KRX UI checkbox parameter for adjusted=True; a changed result would diagnose the missing checkbox in the pykrx direct backend path, not certify the public pykrx stock wrapper or all KRX history.",
        ],
    }

def tests():
    class Index(list):
        @property
        def is_unique(self):
            return len(self) == len(set(self))

    class Frame:
        columns = list(FIELDS) + ["거래대금"]

        def __init__(self, days, rows):
            self.index = Index([date.fromisoformat(day) for day in days])
            self.rows = rows

        def iterrows(self):
            return iter(zip(self.index, self.rows))

    good = {"시가": 100, "고가": 110, "저가": 90, "종가": 105, "거래량": 5, "거래대금": 515}
    class T(unittest.TestCase):
        def test_fixed_scope(self):
            self.assertEqual(len(CODES), 15)
            self.assertEqual(len(TASKS), 30)
            self.assertEqual([x[1] for x in TASKS[:2]], [True, False])

        def test_traded_row(self):
            rows = parse_frame(Frame([START], [good]), CODES[0])
            self.assertEqual(rows[0]["status"], "TRADED")
            self.assertEqual(rows[0]["close"], 105)

        def test_no_trade_preserved(self):
            row = dict(good, 시가=0, 고가=0, 저가=0, 거래량=0)
            rows = parse_frame(Frame([START], [row]), CODES[0])
            self.assertEqual(rows[0]["status"], "NO_TRADE")
            self.assertIsNone(rows[0]["close"])
            self.assertEqual(rows[0]["provider_ohlc"]["close"], 105)

        def test_invalid_ohlc_retained(self):
            row = dict(good, 고가=80)
            rows = parse_frame(Frame([START], [row]), CODES[0])
            self.assertEqual(rows[0]["status"], "INVALID_PROVIDER_ROW")
            self.assertEqual(rows[0]["provider_fields"]["high"], "80")

        def test_reject_out_of_scope_date(self):
            with self.assertRaisesRegex(ValueError, "DATES"):
                parse_frame(Frame(["2023-11-30"], [good]), CODES[0])

        def test_raw_exception_is_preserved(self):
            def failing_backend(*args, **kwargs):
                print("KRX provider diagnostic")
                raise RuntimeError("KRX_ENDPOINT_FAILURE")
            result = capture_raw_call(failing_backend, CODES[0], True)
            self.assertEqual(result["status"], "SOURCE_UNAVAILABLE")
            self.assertEqual(result["error_type"], "RuntimeError")
            self.assertEqual(result["error_message"], "PROVIDER_ERROR_REDACTED")
            self.assertTrue(result["backend_stdout_present"])
            self.assertNotIn("backend_stdout", result)

        def test_missing_credentials_stops_before_network(self):
            def unexpected():
                self.fail("session check must not run without credentials")
            with self.assertRaisesRegex(ValueError, "KRX_CREDENTIALS_MISSING"):
                require_auth({}, unexpected)

        def test_failed_auth_rejected(self):
            with self.assertRaisesRegex(ValueError, "KRX_AUTH_SESSION_UNAVAILABLE"):
                require_auth({"KRX_ID": "dummy", "KRX_PW": "dummy"}, lambda: None)
            require_auth({"KRX_ID": "dummy", "KRX_PW": "dummy"}, lambda: object())

        def test_post_trace_records_checkbox_and_json_field_hashes_without_body(self):
            class Response:
                status_code = 200
                headers = {"Content-Type": "application/json"}
                content = b'{"output":[{"TRD_DD":"20261127","TDD_CLSPRC":"100"}]}'
                def json(self):
                    return {"output": [{"TRD_DD": "20261127", "TDD_CLSPRC": "100"}]}
            class FakePost:
                def __init__(self):
                    self.seen = []
                def read(self, **params):
                    self.seen.append(dict(params))
                    return Response()
            trace = []
            wrapped = instrument_post_read(FakePost.read, trace)
            fake = FakePost()
            for flag in (1, 2):
                result = wrapped(fake, bld="test", adjStkPrc=flag, isuCd="TEST", strtDd="20231201", endDd="20261127")
                self.assertEqual(result.status_code, 200)
                self.assertEqual(trace[-1]["adjStkPrc"], flag)
                self.assertEqual(trace[-1]["response_sha256"], hashlib.sha256(Response.content).hexdigest())
                self.assertEqual(trace[-1]["response_json_status"], "OK")
                self.assertEqual(trace[-1]["output_rows"], 1)
                self.assertIn("TDD_CLSPRC", trace[-1]["output_field_sha256"])
            self.assertNotIn("adjStkPrc_check", fake.seen[0])
            self.assertEqual(fake.seen[1]["adjStkPrc_check"], "Y")
            self.assertIsNone(trace[0]["adjStkPrc_check"])
            self.assertEqual(trace[1]["adjStkPrc_check"], "Y")
            self.assertEqual(len(trace), 2)
            self.assertNotIn("body", trace[0])
            self.assertNotIn("headers", trace[0])

        def test_json_error_sanitized(self):
            exc = json.JSONDecodeError("secret-body", "secret-body", 0)
            self.assertEqual(safe_error(exc), "KRX_RESPONSE_NOT_JSON")

        def test_empty_frame_shape_is_preserved(self):
            class EmptyIndex(list):
                @property
                def is_unique(self):
                    return True
            class EmptyFrame:
                columns = []
                shape = (0, 0)
                index = EmptyIndex()
            result = capture_raw_call(lambda *args, **kwargs: EmptyFrame(), CODES[0], False)
            self.assertEqual(result["status"], "SOURCE_UNAVAILABLE")
            self.assertEqual(result["error_message"], "FRAME")
            self.assertEqual(result["frame_shape"], [0, 0])
            self.assertEqual(result["frame_columns"], [])

    result = unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(T)
    )
    return 0 if result.wasSuccessful() else 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--test", action="store_true")
    parser.add_argument("--check-backend", action="store_true")
    parser.add_argument("--out", default="output/fvg-adjustment-flag-probe/source.json")
    args = parser.parse_args()

    if args.test:
        return tests()

    if not args.check_backend:
        # Before importing pykrx, which initializes its authenticated session.
        if not os.getenv("KRX_ID") or not os.getenv("KRX_PW"):
            print("FVG_KRX_FLAG_PROBE_AUTH_FAILED KRX_CREDENTIALS_MISSING")
            return 1

    auth_failed = False
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        from pykrx import stock
        from pykrx.website.krx.market import wrap

        need(version("pykrx") == "1.2.9", "PYKRX_VERSION")
        original, source = verify_backend(wrap.get_market_ohlcv_by_date)
        need(
            wrap.get_market_ohlcv_by_date is not stock.get_market_ohlcv_by_date,
            "PUBLIC_WRAPPER_REJECTED",
        )
        need("adjusted = 2 if adjusted else 1" in source, "ADJUSTMENT_FLAG_MAPPING_CHANGED")
        if not args.check_backend:
            from pykrx.website.comm.auth import get_auth_session
            try:
                require_auth(os.environ, get_auth_session)
            except Exception:
                auth_failed = True
            if not auth_failed:
                result = collect(wrap.get_market_ohlcv_by_date, stock.get_market_ohlcv_by_date)

    if auth_failed:
        print("FVG_KRX_FLAG_PROBE_AUTH_FAILED KRX_AUTH_SESSION_UNAVAILABLE")
        return 1

    if args.check_backend:
        print(
            "FVG_KRX_FLAG_PROBE_BACKEND_OK",
            original.__module__,
            hashlib.sha256(source.encode()).hexdigest(),
        )
        return 0

    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    counts = Counter(block["status"] for block in result["blocks"])
    print("FVG_KRX_FLAG_PROBE", counts, result["blocks_sha256"])
    return 0 if counts == {"CAPTURED": len(TASKS)} else 1


if __name__ == "__main__":
    raise SystemExit(main())
