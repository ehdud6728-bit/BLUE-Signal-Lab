import importlib.util
import sys
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
MODULE_PATH = ROOT / "scripts" / "symbol_450day_research.py"
spec = importlib.util.spec_from_file_location("symbol_450day_research", MODULE_PATH)
mod = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = mod
spec.loader.exec_module(mod)


def make_history(bars=450):
    dates = pd.bdate_range("2022-01-03", periods=bars)
    close = np.linspace(1000.0, 1800.0, bars) + np.sin(np.arange(bars) / 7.0) * 18
    open_ = close * (1 - np.where(np.arange(bars) % 3 == 0, 0.006, -0.002))
    high = np.maximum(open_, close) * 1.012
    low = np.minimum(open_, close) * 0.988
    volume = 100000 + (np.arange(bars) % 17) * 1200
    amount = close * volume
    return pd.DataFrame({
        "Date": dates, "Code": "057680", "Name": "티사이언티픽",
        "Open": open_, "High": high, "Low": low, "Close": close,
        "Volume": volume, "Amount": amount, "Market": "KOSDAQ",
    })


class Symbol450DayResearchTests(unittest.TestCase):
    def test_git_blob_sha_uses_nul_delimited_git_object_header(self):
        self.assertEqual(mod._git_blob_sha(b"hello\\n"), "ce013625030ba8dba906f756967f9e9ca394464a")

    def test_450_actual_bars_is_ready_and_449_is_not(self):
        raw = make_history(450)
        target = {"code": "057680", "name": "티사이언티픽", "market": "KOSDAQ",
                  "asof": raw.Date.iloc[-1].strftime("%Y-%m-%d"),
                  "baseline": {k.lower(): float(raw.iloc[-1][k]) for k in
                               ("Open", "High", "Low", "Close", "Volume", "Amount")}}
        _, summary, _ = mod.analyse_target(mod.normalise_selected(raw), target)
        self.assertEqual(summary["history_bars"], 450)
        self.assertEqual(summary["status"], "READY_450_BARS_UNADJUSTED")

        short = raw.iloc[:-1].copy()
        target_short = dict(target)
        target_short["asof"] = short.Date.iloc[-1].strftime("%Y-%m-%d")
        target_short["baseline"] = {k.lower(): float(short.iloc[-1][k]) for k in
                                    ("Open", "High", "Low", "Close", "Volume", "Amount")}
        _, summary_short, _ = mod.analyse_target(mod.normalise_selected(short), target_short)
        self.assertEqual(summary_short["history_bars"], 449)
        self.assertEqual(summary_short["status"], "INSUFFICIENT_450_BARS")

    def test_future_rows_are_excluded_from_features(self):
        raw = make_history(450)
        target_row = raw.iloc[-1].copy()
        target_date = target_row["Date"].strftime("%Y-%m-%d")
        future = target_row.copy()
        future["Date"] = target_row["Date"] + pd.offsets.BDay(1)
        future["Close"] = 999999
        future["High"] = 1000000
        future["Open"] = 999000
        future["Low"] = 998000
        future["Volume"] = 999999999
        future["Amount"] = 999999999999
        combined = pd.concat([raw, future.to_frame().T], ignore_index=True)
        combined["Date"] = pd.to_datetime(combined["Date"])
        target = {"code": "057680", "name": "티사이언티픽", "market": "KOSDAQ",
                  "asof": target_date,
                  "baseline": {k.lower(): float(target_row[k]) for k in
                               ("Open", "High", "Low", "Close", "Volume", "Amount")}}
        _, summary, _ = mod.analyse_target(mod.normalise_selected(combined), target)
        self.assertEqual(summary["future_rows_excluded_in_loaded_2022_2025_rows"], 1)
        self.assertEqual(summary["last_date"], target_date)
        self.assertEqual(summary["target_ohlcv"]["close"], float(target_row["Close"]))

    def test_indicator_formulas_and_wick_bounds(self):
        raw = make_history(500)
        f = mod.build_features(raw)
        last = f.iloc[-1]
        self.assertAlmostEqual(last["ma5"], raw.Close.tail(5).mean(), places=8)
        self.assertAlmostEqual(last["ma20_slope3_pct"],
            (f.ma20.iloc[-1] / f.ma20.iloc[-4] - 1) * 100, places=8)
        self.assertTrue(0 <= last["rsi14"] <= 100)
        self.assertTrue(0 <= last["mfi14"] <= 100)
        self.assertTrue(0 <= last["upper_wick_ratio"] <= 1)
        self.assertTrue(0 <= last["lower_wick_ratio"] <= 1)
        self.assertAlmostEqual(last["bb20_upper_shift26"], f.bb20_upper.iloc[-27], places=8)
        self.assertAlmostEqual(last["env20_lower_20pct"], last["ma20"] * 0.8, places=8)

    def test_20_bar_return_uses_close_20_sessions_earlier(self):
        raw = make_history(450)
        target_row = raw.iloc[-1]
        target = {"code": "057680", "name": "티사이언티픽", "market": "KOSDAQ",
                  "asof": target_row.Date.strftime("%Y-%m-%d"),
                  "baseline": {k.lower(): float(target_row[k]) for k in
                               ("Open", "High", "Low", "Close", "Volume", "Amount")}}
        _, summary, _ = mod.analyse_target(mod.normalise_selected(raw), target)
        expected = (raw.Close.iloc[-1] / raw.Close.iloc[-21] - 1) * 100
        self.assertAlmostEqual(summary["returns_pct"]["20"], expected, places=4)

    def test_duplicate_code_date_is_rejected(self):
        raw = make_history(450)
        raw = pd.concat([raw, raw.iloc[[-1]]], ignore_index=True)
        with self.assertRaisesRegex(ValueError, "DUPLICATE_CODE_DATE"):
            mod.normalise_selected(raw)

    def test_invalid_ohlc_is_rejected(self):
        raw = make_history(450)
        raw.loc[10, "High"] = raw.loc[10, "Low"] - 1
        with self.assertRaisesRegex(ValueError, "INVALID_SELECTED_SOURCE_ROWS"):
            mod.normalise_selected(raw)

    def test_asof_target_candle_missing_is_rejected(self):
        raw = make_history(450).iloc[:-1].copy()
        target = {"code": "057680", "name": "티사이언티픽", "market": "KOSDAQ",
                  "asof": "2024-12-30",
                  "baseline": {"open": 1, "high": 1, "low": 1, "close": 1, "volume": 1, "amount": 1}}
        with self.assertRaisesRegex(ValueError, "TARGET_CANDLE_MISSING"):
            mod.analyse_target(mod.normalise_selected(raw), target)


if __name__ == "__main__":
    unittest.main(verbosity=2)
