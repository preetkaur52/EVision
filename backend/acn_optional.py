"""
Optional read-only parser for the incomplete Caltech ACN dataset
(`data/raw/acn_caltech_partial_15000.json`).

The raw file is truncated JSON (14,999 complete sessions from May 2018 to Jan 2019).
This helper closes the JSON array/object strictly in memory and never alters
any file in `data/raw/`.
"""

from __future__ import annotations

import json
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def _to_pacific_local(dt_utc: datetime) -> datetime:
    """Convert UTC datetime to America/Los_Angeles without requiring tzdata on Windows."""
    try:
        return dt_utc.astimezone(ZoneInfo("America/Los_Angeles"))
    except ZoneInfoNotFoundError:
        # 2018 PDT ran 2018-03-11 10:00 UTC to 2018-11-04 09:00 UTC
        dst_start = datetime(2018, 3, 11, 10, 0, tzinfo=timezone.utc)
        dst_end = datetime(2018, 11, 4, 9, 0, tzinfo=timezone.utc)
        offset = timedelta(hours=-7) if dst_start <= dt_utc < dst_end else timedelta(hours=-8)
        return dt_utc.astimezone(timezone(offset))


def load_acn_optional_summary(project_root: Path) -> dict[str, Any]:
    raw_path = project_root / "data" / "raw" / "acn_caltech_partial_15000.json"
    if not raw_path.exists():
        return {
            "available": False,
            "status": "not_found",
            "note": "Optional ACN Caltech file not present.",
        }

    text = raw_path.read_text(encoding="utf-8").rstrip()
    if text.endswith(","):
        text = text[:-1]
    if not text.endswith("]}"):
        text = text + "]}"

    payload = json.loads(text)
    items = payload.get("_items", [])

    hourly_counts: Counter[int] = Counter()
    stations = set()
    total_kwh = 0.0
    min_dt: datetime | None = None
    max_dt: datetime | None = None

    for row in items:
        stations.add(row.get("stationID", ""))
        kwh = float(row.get("kWhDelivered") or 0.0)
        total_kwh += kwh
        conn = row.get("connectionTime")
        if conn:
            dt_utc = datetime.strptime(conn, "%a, %d %b %Y %H:%M:%S %Z").replace(
                tzinfo=timezone.utc
            )
            dt_local = _to_pacific_local(dt_utc)
            hourly_counts[dt_local.hour] += 1
            if min_dt is None or dt_local < min_dt:
                min_dt = dt_local
            if max_dt is None or dt_local > max_dt:
                max_dt = dt_local

    hourly_profile = [
        {"hour": h, "session_count": hourly_counts.get(h, 0)} for h in range(24)
    ]

    return {
        "available": True,
        "status": "incomplete_partial_extract",
        "site": "Caltech ACN (Optional Benchmark)",
        "timezone": "America/Los_Angeles",
        "sessions_recovered": len(items),
        "unique_stations": len(stations),
        "total_kwh_delivered": round(total_kwh, 2),
        "avg_kwh_per_session": round(total_kwh / len(items), 2) if items else 0.0,
        "date_range_local": {
            "start": min_dt.strftime("%Y-%m-%d") if min_dt else None,
            "end": max_dt.strftime("%Y-%m-%d") if max_dt else None,
        },
        "note": (
            "Partial JSON extract ending 2019-01-01 (54 chargers at one campus). "
            "Kept optional for reference; all primary demand & ML models use Beijing 2025."
        ),
        "hourly_profile": hourly_profile,
    }
