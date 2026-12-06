"""Seasonal-festival forecaster, version 1 (ADR-042).

Pure functions, no database. The model is deliberately simple and explainable:

* **Baseline:** for each weekday × hour (IST), a recency-weighted mean of past waiting times on ordinary days
  (half-life three weeks), falling back to the hour's mean across weekdays.
* **Recent level:** the last fortnight's ratio to the baseline, kept within ±20 %, so a generally
  busier or quieter season shifts the forecast.
* **Festival effect:** on festival days, waits are multiplied by a factor learned from past festival
  days at the temple, shrunk towards a prior (the temple's own festival ×2.0, a busy national
  festival ×1.5, other ×1.15).
* **Range:** an 80 % interval from the 10th and 90th percentile of past errors at that hour.
* **Monitoring:** the last week is held out, predicted from the weeks before it, and scored
  (MAE, coverage, bias).
"""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, timedelta

HALF_LIFE_DAYS = 21.0
RECENT_DAYS = 14
LEVEL_CLAMP = (0.8, 1.2)
SHRINK_K = 2.0
PRIORS = {"temple": 2.0, "busy": 1.5, "other": 1.15}
MIN_HISTORY_DAYS = 3
MIN_BACKTEST_TRAIN_DAYS = 14
HOLDOUT_DAYS = 7


@dataclass(frozen=True)
class Festival:
    key: str
    starts_on: date
    ends_on: date
    busy: bool
    temple_festival: bool

    @property
    def category(self) -> str:
        return "temple" if self.temple_festival else "busy" if self.busy else "other"

    def covers(self, d: date) -> bool:
        return self.starts_on <= d <= self.ends_on


@dataclass(frozen=True)
class Cell:
    day: date
    hour: int
    p50: float
    lo: float
    hi: float
    festival_key: str | None
    festival_factor: float


@dataclass
class Fit:
    baseline: dict[tuple[int, int], float]
    hour_mean: dict[int, float]
    residuals: dict[int, list[float]]
    factors: dict[str, float]
    level: float
    hours: list[int]
    training_points: int
    training_days: int
    festival_days_seen: int
    first_day: date | None = None
    notes: list[str] = field(default_factory=list)


def weekday(d: date) -> int:
    """0 = Sunday … 6 = Saturday, like the API."""
    return (d.weekday() + 1) % 7


def festival_on(d: date, festivals: list[Festival]) -> Festival | None:
    """The most significant festival on a day (temple's own first, then busy, then other)."""
    rank = {"temple": 0, "busy": 1, "other": 2}
    hits = sorted((f for f in festivals if f.covers(d)), key=lambda f: rank[f.category])
    return hits[0] if hits else None


def _weighted_mean(values: list[tuple[float, float]]) -> float:
    total = sum(w for _, w in values)
    return sum(v * w for v, w in values) / total if total > 0 else 0.0


def _quantile(xs: list[float], q: float) -> float:
    s = sorted(xs)
    if not s:
        return 0.0
    pos = (len(s) - 1) * q
    lo, hi = math.floor(pos), math.ceil(pos)
    return s[lo] + (s[hi] - s[lo]) * (pos - lo)


def fit(history: dict[tuple[date, int], float], festivals: list[Festival], as_of: date) -> Fit:
    """Learns the model from hourly mean waits keyed by (IST date, hour) before `as_of`."""
    hist = {k: v for k, v in history.items() if k[0] < as_of}
    days = sorted({d for d, _ in hist})
    fit_ = Fit({}, {}, defaultdict(list), dict(PRIORS), 1.0, [], len(hist), len(days), 0)
    if not hist:
        return fit_
    fit_.first_day = days[0]
    fit_.hours = sorted({h for _, h in hist})

    def weight(d: date) -> float:
        return 0.5 ** ((as_of - d).days / HALF_LIFE_DAYS)

    ordinary = {k: v for k, v in hist.items() if festival_on(k[0], festivals) is None}
    cells: dict[tuple[int, int], list[tuple[float, float]]] = defaultdict(list)
    hours: dict[int, list[tuple[float, float]]] = defaultdict(list)
    for (d, h), v in ordinary.items():
        cells[(weekday(d), h)].append((v, weight(d)))
        hours[h].append((v, weight(d)))
    fit_.hour_mean = {h: _weighted_mean(vs) for h, vs in hours.items()}
    fit_.baseline = {k: _weighted_mean(vs) for k, vs in cells.items() if len(vs) >= 2}

    # Recent level relative to the baseline.
    recent = [(v, base_for(fit_, d, h)) for (d, h), v in ordinary.items() if (as_of - d).days <= RECENT_DAYS]
    recent = [(v, b) for v, b in recent if b is not None and b > 0]
    if len(recent) >= 10:
        ratio = sum(v for v, _ in recent) / sum(b for _, b in recent)
        fit_.level = min(max(ratio, LEVEL_CLAMP[0]), LEVEL_CLAMP[1])

    # Errors on ordinary days, per hour, for the 80 % range.
    for (d, h), v in ordinary.items():
        b = base_for(fit_, d, h)
        if b is not None:
            fit_.residuals[h].append(v - b * fit_.level)

    # Festival factors learned from past festival days, shrunk towards the priors.
    observed: dict[str, list[float]] = defaultdict(list)
    festival_days: set[date] = set()
    by_day: dict[date, list[tuple[float, float]]] = defaultdict(list)
    for (d, h), v in hist.items():
        f = festival_on(d, festivals)
        b = base_for(fit_, d, h)
        if f is not None and b is not None and b > 0:
            by_day[d].append((v, b))
    for d, pairs in by_day.items():
        f = festival_on(d, festivals)
        assert f is not None
        festival_days.add(d)
        observed[f.category].append(sum(v for v, _ in pairs) / sum(b for _, b in pairs))
    for cat, prior in PRIORS.items():
        obs = observed.get(cat, [])
        n = len(obs)
        f = (sum(obs) + SHRINK_K * prior) / (n + SHRINK_K) if n else prior
        fit_.factors[cat] = min(max(f, 0.5), 5.0)
    fit_.festival_days_seen = len(festival_days)
    return fit_


def base_for(fit_: Fit, d: date, h: int) -> float | None:
    if (weekday(d), h) in fit_.baseline:
        return fit_.baseline[(weekday(d), h)]
    return fit_.hour_mean.get(h)


def predict(fit_: Fit, days: list[date], festivals: list[Festival], widen: float = 1.0) -> list[Cell]:
    """Hourly cells; `widen` stretches each range around its middle (calibration, see `backtest`)."""
    out: list[Cell] = []
    for d in days:
        f = festival_on(d, festivals)
        factor = fit_.factors[f.category] if f else 1.0
        for h in fit_.hours:
            b = base_for(fit_, d, h)
            if b is None:
                continue
            p50 = max(b * fit_.level, 0.0)
            res = fit_.residuals.get(h, [])
            if len(res) >= 8:
                lo, hi = p50 + _quantile(res, 0.1), p50 + _quantile(res, 0.9)
            else:
                lo, hi = p50 * 0.7, p50 * 1.3
            lo, hi = min(lo, p50), max(hi, p50)
            lo, hi = max(p50 - widen * (p50 - lo), 0.0), p50 + widen * (hi - p50)
            out.append(
                Cell(
                    day=d,
                    hour=h,
                    p50=round(p50 * factor, 1),
                    lo=round(lo * factor, 1),
                    hi=round(hi * factor, 1),
                    festival_key=f.key if f else None,
                    festival_factor=round(factor, 3),
                )
            )
    return out


TARGET_COVERAGE = 0.8
WIDEN_LIMITS = (1.0, 4.0)


@dataclass(frozen=True)
class Backtest:
    mae: float
    coverage: float
    bias: float
    points: int
    #: How much to stretch future ranges so that about 80 % of hours fall inside them.
    widen: float
    #: True when `coverage` was measured on a week the calibration never saw.
    calibrated: bool


def _holdout(
    history: dict[tuple[date, int], float], festivals: list[Festival], end: date, widen: float = 1.0
) -> list[tuple[Cell, float]] | None:
    """Fit on everything before the week ending at `end`, predict that week, pair predictions with actuals."""
    start = end - timedelta(days=HOLDOUT_DAYS)
    if len({d for d, _ in history if d < start}) < MIN_BACKTEST_TRAIN_DAYS:
        return None
    model = fit(history, festivals, start)
    days = [start + timedelta(days=i) for i in range(HOLDOUT_DAYS)]
    preds = {(c.day, c.hour): c for c in predict(model, days, festivals, widen)}
    pairs = [(preds[(d, h)], y) for (d, h), y in history.items() if start <= d < end and (d, h) in preds]
    return pairs if len(pairs) >= 10 else None


def calibrate(pairs: list[tuple[Cell, float]]) -> float:
    """
    The smallest stretch of the ranges that would have put 80 % of these actual values inside them
    (split-conformal style). Never narrows the ranges; capped so one odd week cannot make them useless.
    """
    needed: list[float] = []
    for c, y in pairs:
        half = (c.hi - c.p50) if y >= c.p50 else (c.p50 - c.lo)
        gap = abs(y - c.p50)
        needed.append(gap / half if half > 0 else (0.0 if gap == 0 else WIDEN_LIMITS[1]))
    k = _quantile(needed, TARGET_COVERAGE)
    return round(min(max(k, WIDEN_LIMITS[0]), WIDEN_LIMITS[1]), 2)


def backtest(
    history: dict[tuple[date, int], float], festivals: list[Festival], as_of: date
) -> Backtest | None:
    """
    Score the model on the last week it did not see, with honest calibration:
    the range stretch is learned on the week before, then checked on the last week. With too little history
    for two weeks, the stretch is learned on the last week (for future ranges) and the coverage reported is
    the uncalibrated one, so we never report a number the calibration was fitted to.
    """
    last = _holdout(history, festivals, as_of)
    if last is None:
        return None
    earlier = _holdout(history, festivals, as_of - timedelta(days=HOLDOUT_DAYS))
    if earlier is not None:
        widen = calibrate(earlier)
        scored = _holdout(history, festivals, as_of, widen) or last
        calibrated = True
    else:
        widen = calibrate(last)
        scored = last
        calibrated = False
    errs = [c.p50 - y for c, y in scored]
    inside = sum(1 for c, y in scored if c.lo <= y <= c.hi)
    # Future ranges use the stretch learned from the most recent week too (the later week wins if larger).
    widen = max(widen, calibrate(last))
    return Backtest(
        mae=round(sum(abs(e) for e in errs) / len(errs), 2),
        coverage=round(inside / len(errs), 3),
        bias=round(sum(errs) / len(errs), 2),
        points=len(errs),
        widen=widen,
        calibrated=calibrated,
    )
