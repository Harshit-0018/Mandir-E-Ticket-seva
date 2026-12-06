"""Forecast job: `python -m mds_intelligence.forecast.job` (hourly in GitHub Actions; ADR-018, ADR-042).

Needs DATABASE_URL (or MDS_INTEL_DATABASE_URL). Writes nothing for temples without enough history except a
SKIPPED run record, so the console can say why there is no forecast.
"""

from __future__ import annotations

import argparse
import logging
import os
import sys
from datetime import UTC, datetime, timedelta

import psycopg

from . import MODEL_VERSION
from .model import MIN_HISTORY_DAYS, Backtest, backtest, fit, predict
from .store import ist_today

log = logging.getLogger("forecast")


def _note(bt: Backtest | None) -> str:
    if bt is None:
        return "Not enough history yet to measure accuracy"
    how = "checked on the last week" if bt.calibrated else "not yet checked on an unseen week"
    return f"Ranges widened ×{bt.widen:.2f} so about 80% of hours fall inside ({how})"


def run(
    database_url: str, horizon_days: int, now: datetime | None = None, only: str | None = None
) -> dict[str, int]:
    from . import store

    now = now or datetime.now(UTC)
    today = ist_today(now)
    days = [today + timedelta(days=i) for i in range(horizon_days)]
    counts = {"ok": 0, "skipped": 0, "failed": 0}
    with psycopg.connect(database_url, autocommit=True) as conn:
        for temple_id, slug in store.temples(conn):
            if only and slug != only:
                continue
            started = datetime.now(UTC)
            try:
                hist, sources = store.history(conn, temple_id, now)
                fests = store.festivals(conn, slug, today - timedelta(weeks=store.HISTORY_WEEKS), days[-1])
                model = fit(hist, fests, today)
                base = {
                    "version": MODEL_VERSION,
                    "started": started,
                    "weeks": round(model.training_days / 7) if model.training_days else 0,
                    "points": model.training_points,
                    "festival_days": model.festival_days_seen,
                    "horizon": horizon_days,
                    "mae": None,
                    "coverage": None,
                    "bias": None,
                }
                if model.training_days < MIN_HISTORY_DAYS or not model.hours:
                    store.write(
                        conn,
                        temple_id,
                        {
                            **base,
                            "status": "SKIPPED",
                            "note": f"Only {model.training_days} day(s) of crowd history",
                        },
                        [],
                        sources,
                        None,
                    )
                    counts["skipped"] += 1
                    continue
                bt = backtest(hist, fests, today)
                cells = [
                    c
                    for c in predict(model, days, fests, bt.widen if bt else 1.0)
                    if not (c.day == today and c.hour < (now + store.IST).hour)
                ]
                data_class = "SIMULATED" if store.any_simulated(conn, sources) else "FORECAST"
                store.write(
                    conn,
                    temple_id,
                    {
                        **base,
                        "status": "OK",
                        "mae": bt.mae if bt else None,
                        "coverage": bt.coverage if bt else None,
                        "bias": bt.bias if bt else None,
                        "note": _note(bt),
                    },
                    cells,
                    sources,
                    data_class,
                )
                counts["ok"] += 1
                log.info("%s: %d hourly forecasts (%s)", slug, len(cells), data_class)
            except Exception as exc:  # one temple's problem must not stop the others
                log.exception("%s: forecast failed", slug)
                counts["failed"] += 1
                try:
                    store.write(
                        conn,
                        temple_id,
                        {
                            "version": MODEL_VERSION,
                            "started": started,
                            "weeks": 0,
                            "points": 0,
                            "festival_days": 0,
                            "horizon": horizon_days,
                            "mae": None,
                            "coverage": None,
                            "bias": None,
                            "status": "FAILED",
                            "note": str(exc)[:300],
                        },
                        [],
                        set(),
                        None,
                    )
                except Exception:
                    log.exception("%s: could not record the failure", slug)
    return counts


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Write crowd forecasts for every temple with crowd history.")
    parser.add_argument("--horizon-days", type=int, default=14)
    parser.add_argument("--temple", help="Only this temple (slug); for tests and one-off runs.")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    url = os.environ.get("DATABASE_URL") or os.environ.get("MDS_INTEL_DATABASE_URL")
    if not url:
        log.warning("DATABASE_URL is not set: nothing to do")
        return 0
    counts = run(url, args.horizon_days, only=args.temple)
    log.info("done: %s", counts)
    return 1 if counts["failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
