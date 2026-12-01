from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from acn_optional import load_acn_optional_summary


PROJECT_ROOT = Path(__file__).resolve().parent.parent
OUTPUTS_DIR = PROJECT_ROOT / "outputs"
MODELS_DIR = PROJECT_ROOT / "models"


def _load_json(path: Path) -> Any:
    if not path.exists():
        raise FileNotFoundError(
            f"Required pipeline output missing: {path}. "
            "Run the Spark Scala pipeline (`EVisionPipeline`) first."
        )
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


class EVisionStore:
    """In-memory repository backed strictly by Spark/MLlib JSON outputs."""

    def __init__(self) -> None:
        self.beijing_overview: dict[str, Any] = {}
        self.beijing_hourly: list[dict[str, Any]] = []
        self.beijing_hourly_ww: list[dict[str, Any]] = []
        self.beijing_daily: list[dict[str, Any]] = []
        self.beijing_equipment: list[dict[str, Any]] = []
        self.beijing_site_types: list[dict[str, Any]] = []
        self.beijing_power_tiers: list[dict[str, Any]] = []
        self.beijing_top_stations: list[dict[str, Any]] = []

        self.ml_metrics: list[dict[str, Any]] = []
        self.ml_seasonal: list[dict[str, Any]] = []
        self.ml_feature_importance: list[dict[str, Any]] = []
        self.ml_actual_vs_pred: list[dict[str, Any]] = []
        self.ml_slot_baselines: list[dict[str, Any]] = []
        self.model_metadata: dict[str, Any] = {}

        self.india_overview: dict[str, Any] = {}
        self.india_states: list[dict[str, Any]] = []
        self.india_operators: list[dict[str, Any]] = []
        self.india_recommendations: list[dict[str, Any]] = []
        self.india_stations: list[dict[str, Any]] = []

        self._acn_cache: dict[str, Any] | None = None
        self.loaded = False

    def load_all(self) -> None:
        b = OUTPUTS_DIR / "beijing"
        m = OUTPUTS_DIR / "ml"
        ind = OUTPUTS_DIR / "india"

        self.beijing_overview = _load_json(b / "overview_summary.json")
        self.beijing_hourly = _load_json(b / "hourly_demand.json")
        self.beijing_hourly_ww = _load_json(b / "hourly_weekday_weekend.json")
        self.beijing_daily = _load_json(b / "daily_demand.json")
        self.beijing_equipment = _load_json(b / "equipment_breakdown.json")
        self.beijing_site_types = _load_json(b / "station_site_types.json")
        self.beijing_power_tiers = _load_json(b / "station_power_tiers.json")
        self.beijing_top_stations = _load_json(b / "top_stations.json")

        self.ml_metrics = _load_json(m / "model_metrics.json")
        self.ml_seasonal = _load_json(m / "seasonal_evaluation.json")
        self.ml_feature_importance = _load_json(m / "feature_importance.json")
        self.ml_actual_vs_pred = _load_json(m / "actual_vs_predicted.json")
        self.ml_slot_baselines = _load_json(m / "slot_baselines.json")
        self.model_metadata = _load_json(MODELS_DIR / "model_metadata.json")

        self.india_overview = _load_json(ind / "india_overview.json")
        self.india_states = _load_json(ind / "india_states.json")
        self.india_operators = _load_json(ind / "india_operators.json")
        self.india_recommendations = _load_json(ind / "india_recommendations.json")
        self.india_stations = _load_json(ind / "india_stations_compact.json")

        self.loaded = True

    def get_slot_baseline(
        self, month: int, is_weekend: int, hour: int
    ) -> dict[str, Any]:
        for row in self.ml_slot_baselines:
            if (
                int(row["month_num"]) == month
                and int(row["is_weekend"]) == is_weekend
                and int(row["hour_of_day"]) == hour
            ):
                return row
        raise ValueError(
            f"No baseline slot found for month={month}, is_weekend={is_weekend}, hour={hour}"
        )

    def predict_hour(
        self,
        month: int,
        hour: int,
        day_of_week: int,
        lag_1h_override: float | None = None,
        lag_24h_override: float | None = None,
    ) -> dict[str, Any]:
        is_weekend = 1 if day_of_week in (1, 7) else 0
        slot = self.get_slot_baseline(month, is_weekend, hour)

        lag_1h = (
            float(lag_1h_override)
            if lag_1h_override is not None
            else float(slot["typical_lag_1h"])
        )
        lag_24h = (
            float(lag_24h_override)
            if lag_24h_override is not None
            else float(slot["typical_lag_24h"])
        )
        rolling_3h = (
            (lag_1h + float(slot["typical_rolling_3h"]) * 2.0) / 3.0
            if lag_1h_override is not None
            else float(slot["typical_rolling_3h"])
        )

        lr_meta = self.model_metadata["linear_regression"]
        intercept = float(lr_meta["intercept"])
        coefs = lr_meta["coefficients"]

        features = {
            "hour_d": float(hour),
            "hour_sin": math.sin(2.0 * math.pi * hour / 24.0),
            "hour_cos": math.cos(2.0 * math.pi * hour / 24.0),
            "day_of_week_d": float(day_of_week),
            "is_weekend_d": float(is_weekend),
            "is_july": 1.0 if month == 7 else 0.0,
            "lag_1h": lag_1h,
            "lag_24h": lag_24h,
            "rolling_3h_avg": rolling_3h,
        }

        lr_pred = intercept + sum(
            float(coefs[k]) * v for k, v in features.items()
        )
        lr_pred = max(0.0, round(lr_pred, 1))

        # Adjust GBT/RF baseline proportionally if user entered custom lag demand
        typical_lag_1h = max(1.0, float(slot["typical_lag_1h"]))
        scale_factor = lag_1h / typical_lag_1h if lag_1h_override is not None else 1.0
        gbt_pred = round(max(0.0, float(slot["avg_gbt_pred"]) * scale_factor), 1)
        rf_pred = round(max(0.0, float(slot["avg_rf_pred"]) * scale_factor), 1)

        avg_kwh = float(slot["avg_kwh_per_session"])
        primary_pred = gbt_pred if self.model_metadata.get("best_model_col") == "gbt_pred" else rf_pred

        return {
            "month": month,
            "month_label": "July 2025 (Summer)" if month == 7 else "January 2025 (Winter)",
            "hour": hour,
            "day_of_week": day_of_week,
            "is_weekend": bool(is_weekend),
            "predicted_sessions_primary": primary_pred,
            "predicted_sessions_lr": lr_pred,
            "predicted_sessions_rf": rf_pred,
            "predicted_sessions_gbt": gbt_pred,
            "estimated_energy_kwh": round(primary_pred * avg_kwh, 1),
            "avg_kwh_per_session": avg_kwh,
            "historical_avg_sessions": slot["avg_actual_sessions"],
            "historical_min_sessions": slot["min_actual_sessions"],
            "historical_max_sessions": slot["max_actual_sessions"],
            "inputs_used": {
                "lag_1h": round(lag_1h, 1),
                "lag_24h": round(lag_24h, 1),
                "rolling_3h_avg": round(rolling_3h, 1),
                "custom_lag_applied": lag_1h_override is not None or lag_24h_override is not None,
            },
        }

    def get_acn_optional(self) -> dict[str, Any]:
        if self._acn_cache is None:
            self._acn_cache = load_acn_optional_summary(PROJECT_ROOT)
        return self._acn_cache


store = EVisionStore()
