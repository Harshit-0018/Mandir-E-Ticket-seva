"""Database access for the forecaster (psycopg 3).

Reads crowd history and festivals; writes forecasts and model runs.
"""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta

import psycopg

from .model import Cell, Festival

IST = timedelta(hours=5, minutes=30)
HISTORY_WEEKS = 8


def ist_today(now: datetime) -> date:
    return (now + IST).date()


def temples(conn: psycopg.Connection) -> list[tuple[uuid.UUID, str]]:
    """Active (published) temples that have any crowd history."""
    return conn.execute(
        """
        select t.id, t.slug from temples t
         where t.status = 'ACTIVE'
           and exists (select 1 from crowd_snapshots s where s.temple_id = t.id and s.wait_min is not null)
         order by t.slug
        """
    ).fetchall()


def history(
    conn: psycopg.Connection, temple_id: uuid.UUID, now: datetime
) -> tuple[dict[tuple[date, int], float], set[uuid.UUID]]:
    """Hourly mean waiting minutes (IST date, hour) and the sources behind them.

    Whole-temple readings are used when present; otherwise the gates' readings are averaged.
    """
    rows = conn.execute(
        """
        select as_of, gate_id is null as whole, (wait_min + wait_max) / 2.0 as mid, source_ids
          from crowd_snapshots
         where temple_id = %s and wait_min is not null and as_of >= %s and as_of <= %s
        """,
        (temple_id, now - timedelta(weeks=HISTORY_WEEKS), now),
    ).fetchall()
    whole: dict[tuple[date, int], list[float]] = defaultdict(list)
    gates: dict[tuple[date, int], list[float]] = defaultdict(list)
    sources: set[uuid.UUID] = set()
    for as_of, is_whole, mid, ids in rows:
        local = as_of.astimezone(UTC) + IST
        key = (local.date(), local.hour)
        (whole if is_whole else gates)[key].append(float(mid))
        sources.update(ids)
    out: dict[tuple[date, int], float] = {}
    for key in set(whole) | set(gates):
        vals = whole.get(key) or gates[key]
        out[key] = sum(vals) / len(vals)
    return out, sources


def festivals(conn: psycopg.Connection, slug: str, start: date, end: date) -> list[Festival]:
    rows = conn.execute(
        """
        select f.key, f.starts_on, f.ends_on, f.busy,
               exists (select 1 from festival_temples ft
                        where ft.festival_key = f.key and ft.temple_slug = %s)
          from festivals f
         where f.ends_on >= %s and f.starts_on <= %s
        """,
        (slug, start, end),
    ).fetchall()
    return [Festival(k, s, e, busy, linked) for k, s, e, busy, linked in rows]


def any_simulated(conn: psycopg.Connection, ids: set[uuid.UUID]) -> bool:
    row = conn.execute(
        "select bool_or(is_simulated) from data_sources where id = any(%s)", (list(ids),)
    ).fetchone()
    return bool(row and row[0])


def write(
    conn: psycopg.Connection,
    temple_id: uuid.UUID,
    run: dict,
    cells: list[Cell],
    sources: set[uuid.UUID],
    data_class: str | None,
) -> uuid.UUID:
    """Records the run and replaces the temple's forecast, in one transaction."""
    run_id = uuid.uuid4()
    with conn.transaction():
        conn.execute(
            """
            insert into crowd_model_runs (id, temple_id, model_version, status, started_at, finished_at,
              training_weeks, training_points, festival_days_seen, horizon_days, mae_minutes,
              interval_coverage, bias, data_class, note)
            values (%(id)s, %(temple)s, %(version)s, %(status)s, %(started)s, now(), %(weeks)s, %(points)s,
              %(festival_days)s, %(horizon)s, %(mae)s, %(coverage)s, %(bias)s, %(class)s, %(note)s)
            """,
            {**run, "id": run_id, "temple": temple_id, "class": data_class},
        )
        if run["status"] != "OK":
            return run_id
        conn.execute("delete from crowd_forecasts where temple_id = %s", (temple_id,))
        with conn.cursor() as cur:
            cur.executemany(
                """
                insert into crowd_forecasts (temple_id, local_date, hour, p50, lo, hi, festival_key,
                  festival_factor, data_class, source_ids, model_version, run_id)
                values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                [
                    (
                        temple_id,
                        c.day.isoformat(),
                        c.hour,
                        c.p50,
                        c.lo,
                        c.hi,
                        c.festival_key,
                        c.festival_factor,
                        data_class,
                        list(sources),
                        run["version"],
                        run_id,
                    )
                    for c in cells
                ],
            )
    return run_id
