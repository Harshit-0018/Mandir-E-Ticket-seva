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
