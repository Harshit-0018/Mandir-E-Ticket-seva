from datetime import date, timedelta

from mds_intelligence.forecast.model import Festival, backtest, fit, predict, weekday

TODAY = date(2026, 12, 7)  # a Monday


def synthetic(weeks: int = 8, festival_day: date | None = None, factor: float = 2.0) -> dict:
    """Waits that depend on the hour (busy mornings) and the weekday (busy Sundays)."""
    hist = {}
    for i in range(weeks * 7, 0, -1):
        d = TODAY - timedelta(days=i)
        for h in range(6, 21):
            base = 20 + (40 if h in (7, 8, 9) else 0) + (30 if weekday(d) == 0 else 0)
            hist[(d, h)] = base * (factor if d == festival_day else 1.0)
    return hist


def test_learns_weekday_and_hour_pattern() -> None:
    model = fit(synthetic(), [], TODAY)
    cells = {(c.day, c.hour): c for c in predict(model, [TODAY, TODAY + timedelta(days=6)], [])}
    monday_8 = cells[(TODAY, 8)]
    sunday_8 = cells[(TODAY + timedelta(days=6), 8)]
    monday_14 = cells[(TODAY, 14)]
    assert abs(monday_8.p50 - 60) < 1
    assert abs(sunday_8.p50 - 90) < 1
    assert abs(monday_14.p50 - 20) < 1
    assert monday_14.lo <= monday_14.p50 <= monday_14.hi
    assert model.hours == list(range(6, 21))


def test_festival_effect_prior_and_learned() -> None:
    diwali = Festival(
        "diwali", TODAY + timedelta(days=2), TODAY + timedelta(days=2), busy=True, temple_festival=False
    )
    model = fit(synthetic(), [diwali], TODAY)
    cell = next(c for c in predict(model, [diwali.starts_on], [diwali]) if c.hour == 14)
    assert cell.festival_key == "diwali"
    assert cell.festival_factor == 1.5  # prior: no past festival days seen
    assert abs(cell.p50 - 30) < 1

    past = TODAY - timedelta(days=10)
    own = [Festival("utsav", past, past, busy=True, temple_festival=True)]
    learned = fit(synthetic(festival_day=past, factor=3.0), own, TODAY)
    assert learned.festival_days_seen == 1
    # one observed day at ×3 shrunk towards the ×2 prior with weight 2: (3 + 2·2) / 3
    assert abs(learned.factors["temple"] - 7 / 3) < 0.01
    # festival days do not distort the ordinary baseline
    assert abs(predict(learned, [TODAY], [])[2].p50 - 60) < 1


def test_backtest_scores_a_held_out_week() -> None:
    bt = backtest(synthetic(), [], TODAY)
    assert bt is not None
    assert bt.mae < 1 and bt.coverage == 1.0 and abs(bt.bias) < 1
    assert backtest(synthetic(weeks=2), [], TODAY) is None  # not enough history


def test_no_history_means_no_forecast() -> None:
    model = fit({}, [], TODAY)
    assert model.hours == [] and predict(model, [TODAY], []) == []


def noisy(weeks: int = 8, seed: int = 7) -> dict:
    """Same pattern plus day-to-day noise the in-sample residuals understate (a level shift per day)."""
    import random

    rnd = random.Random(seed)  # noqa: S311 - reproducible test data, not security
    hist = {}
    for i in range(weeks * 7, 0, -1):
        d = TODAY - timedelta(days=i)
        day_shift = rnd.gauss(0, 8)
        for h in range(6, 21):
            base = 20 + (40 if h in (7, 8, 9) else 0) + (30 if weekday(d) == 0 else 0)
            hist[(d, h)] = max(0.0, base + day_shift + rnd.gauss(0, 3))
    return hist


def test_calibration_widens_ranges_to_about_80_percent_on_an_unseen_week() -> None:
    hist = noisy()
    raw = backtest(hist, [], TODAY)
    assert raw is not None and raw.calibrated
    assert raw.widen > 1.0  # in-sample residuals were too narrow
    # Coverage is measured on the last week with the stretch learned on the week before it.
    assert 0.65 <= raw.coverage <= 0.97
    model = fit(hist, [], TODAY)
    narrow = predict(model, [TODAY], [])
    wide = predict(model, [TODAY], [], raw.widen)
    for n, w in zip(narrow, wide, strict=True):
        assert w.p50 == n.p50
        assert w.lo <= n.lo and w.hi >= n.hi
        assert w.lo >= 0


def test_calibration_never_narrows_and_is_capped() -> None:
    from mds_intelligence.forecast.model import Cell, calibrate

    c = Cell(day=TODAY, hour=8, p50=50, lo=40, hi=60, festival_key=None, festival_factor=1.0)
    assert calibrate([(c, 50.0)] * 20) == 1.0  # perfect forecasts: keep the range
    assert calibrate([(c, 500.0)] * 20) == 4.0  # wild week: capped
    assert calibrate([(c, 75.0)] * 20) == 2.5  # needs 2.5× the upper half-width
