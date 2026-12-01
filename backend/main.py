from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.responses import HTMLResponse, RedirectResponse

from data_store import store
from schemas import PredictRequest


@asynccontextmanager
async def lifespan(_app: FastAPI):
    store.load_all()
    yield


OPENAPI_TAGS = [
    {
        "name": "System",
        "description": "Service health and readiness check.",
    },
    {
        "name": "Overview & Station Analysis",
        "description": "Hourly, daily, and station-level charging insights from the Beijing 2025 dataset.",
    },
    {
        "name": "Demand Prediction",
        "description": "Hourly demand forecasts and model validation metrics from Spark MLlib.",
    },
    {
        "name": "India Map & Recommendations",
        "description": "Indian charging station locations, state summaries, and expansion recommendations.",
    },
    {
        "name": "Optional Reference",
        "description": "Optional incomplete Caltech ACN dataset summary (excluded from main dashboard).",
    },
]

app = FastAPI(
    title="EVision API",
    description=(
        "Backend API for **EVision — EV Charging Demand Prediction & Location Recommendation System**. "
        "Powered by Apache Spark 4.3.0, Spark MLlib, and verified charging station datasets."
    ),
    version="1.0.0",
    openapi_tags=OPENAPI_TAGS,
    docs_url=None,
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "https://e-vision-lyart.vercel.app",
],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _ensure_loaded() -> None:
    if not store.loaded:
        store.load_all()


@app.get("/", include_in_schema=False)
def root_redirect() -> RedirectResponse:
    return RedirectResponse(url="/docs")


@app.get("/docs", include_in_schema=False)
def custom_swagger_ui() -> HTMLResponse:
    swagger = get_swagger_ui_html(
        openapi_url=app.openapi_url or "/openapi.json",
        title="EVision — API Documentation",
        swagger_ui_parameters={
            "defaultModelsExpandDepth": -1,
            "docExpansion": "list",
            "filter": True,
            "displayRequestDuration": True,
        },
    )
    custom_theme = """
    <style>
      body {
        background: #f8fafc;
        margin: 0;
        font-family: Inter, system-ui, -apple-system, sans-serif;
      }
      .evision-banner {
        background: linear-gradient(135deg, #ffffff 0%, #ecfdf5 55%, #eff6ff 100%);
        border-bottom: 1px solid #e2e8f0;
        padding: 24px 16px;
        text-align: center;
      }
      .evision-banner h1 {
        margin: 0;
        font-size: 30px;
        font-weight: 800;
        letter-spacing: -0.02em;
        color: #047857;
      }
      .evision-banner p {
        margin: 6px 0 0;
        font-size: 14px;
        color: #475569;
      }
      .swagger-ui .topbar { display: none; }
      .swagger-ui .info { margin: 24px 0 16px; }
      .swagger-ui .info .title { color: #0f172a; font-weight: 700; }
      .swagger-ui .scheme-container {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
      }
      .swagger-ui .opblock-tag {
        border-bottom: 1px solid #e2e8f0;
        color: #0f172a;
        font-size: 18px;
      }
      .swagger-ui .opblock {
        border-radius: 12px;
        border: 1px solid #e2e8f0;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
        background: #ffffff;
      }
      .swagger-ui .opblock.opblock-get {
        border-color: #bae6fd;
        background: #f0f9ff;
      }
      .swagger-ui .opblock.opblock-get .opblock-summary-method {
        background: #0284c7;
        border-radius: 8px;
      }
      .swagger-ui .opblock.opblock-post {
        border-color: #a7f3d0;
        background: #ecfdf5;
      }
      .swagger-ui .opblock.opblock-post .opblock-summary-method {
        background: #059669;
        border-radius: 8px;
      }
      .swagger-ui .btn.execute {
        background-color: #059669;
        border-color: #059669;
        border-radius: 8px;
      }
    </style>
    <div class="evision-banner">
      <h1>EVision</h1>
      <p>EV Charging Demand Prediction &amp; Location Recommendation API</p>
    </div>
    """
    html = swagger.body.decode("utf-8").replace("<body>", f"<body>{custom_theme}", 1)
    return HTMLResponse(content=html)


@app.get(
    "/api/health",
    tags=["System"],
    summary="Check API health",
    description="Confirms the backend is running and reports loaded dataset and model readiness.",
)
def health() -> dict:
    _ensure_loaded()
    return {
        "status": "ok",
        "beijing_cleaned_transactions": store.beijing_overview.get("cleaned_transactions"),
        "india_unique_stations": store.india_overview.get("unique_stations"),
        "best_ml_model": store.model_metadata.get("best_model"),
        "spark_version": store.model_metadata.get("spark_version"),
    }


# ---------------------------------------------------------------------------
# Overview & Station Analysis (Beijing 2025)
# ---------------------------------------------------------------------------


@app.get(
    "/api/beijing/overview",
    tags=["Overview & Station Analysis"],
    summary="Get charging demand summary",
    description="Returns overall charging sessions, electricity delivered, peak hour, and AC/DC equipment split.",
)
def beijing_overview() -> dict:
    _ensure_loaded()
    return {
        "summary": store.beijing_overview,
        "equipment_breakdown": store.beijing_equipment,
    }


@app.get(
    "/api/beijing/hourly",
    tags=["Overview & Station Analysis"],
    summary="Get hourly demand profile",
    description="Returns 24-hour demand averages and weekday vs weekend charging trends.",
)
def beijing_hourly(
    month: str = Query("ALL", description="Filter by ALL, 2025-01, or 2025-07"),
) -> dict:
    _ensure_loaded()
    hourly = [r for r in store.beijing_hourly if r.get("month_tag") == month]
    if not hourly:
        raise HTTPException(
            status_code=400, detail="Invalid month filter. Use ALL, 2025-01, or 2025-07."
        )
    return {
        "month": month,
        "hourly": hourly,
        "weekday_weekend": store.beijing_hourly_ww,
    }


@app.get(
    "/api/beijing/daily",
    tags=["Overview & Station Analysis"],
    summary="Get daily demand trend",
    description="Returns daily charging session counts and energy consumption across January and July 2025.",
)
def beijing_daily(
    month: str = Query("ALL", description="Filter by ALL, 2025-01, or 2025-07"),
) -> dict:
    _ensure_loaded()
    if month == "ALL":
        rows = store.beijing_daily
    elif month in ("2025-01", "2025-07"):
        rows = [r for r in store.beijing_daily if r.get("month_tag") == month]
    else:
        raise HTTPException(status_code=400, detail="Invalid month filter.")
    return {"month": month, "daily": rows}


@app.get(
    "/api/beijing/stations",
    tags=["Overview & Station Analysis"],
    summary="Get station infrastructure breakdown",
    description="Returns charging activity grouped by site type, station power tier, and top 50 stations.",
)
def beijing_stations() -> dict:
    _ensure_loaded()
    return {
        "site_types": store.beijing_site_types,
        "power_tiers": store.beijing_power_tiers,
        "top_stations": store.beijing_top_stations,
    }


# ---------------------------------------------------------------------------
# Demand Prediction (Spark MLlib)
# ---------------------------------------------------------------------------


@app.get(
    "/api/ml/evaluation",
    tags=["Demand Prediction"],
    summary="Get ML model evaluation metrics",
    description="Returns accuracy metrics (R2, RMSE, MAE, MAPE) and feature importance for all Spark MLlib models.",
)
def ml_evaluation() -> dict:
    _ensure_loaded()
    return {
        "metadata": store.model_metadata,
        "models": store.ml_metrics,
        "seasonal": store.ml_seasonal,
        "feature_importance": store.ml_feature_importance,
    }


@app.get(
    "/api/ml/predictions",
    tags=["Demand Prediction"],
    summary="Get held-out test validation series",
    description="Returns actual vs predicted hourly counts on the 2025 held-out test weeks.",
)
def ml_predictions(
    month: str = Query("ALL", description="Filter by ALL, 2025-01, or 2025-07"),
) -> dict:
    _ensure_loaded()
    if month == "ALL":
        rows = store.ml_actual_vs_pred
    elif month in ("2025-01", "2025-07"):
        rows = [r for r in store.ml_actual_vs_pred if r.get("month_tag") == month]
    else:
        raise HTTPException(status_code=400, detail="Invalid month filter.")
    return {"month": month, "predictions": rows}


@app.post(
    "/api/ml/predict",
    tags=["Demand Prediction"],
    summary="Forecast hourly EV demand",
    description="Generates an estimated hourly charging forecast and 24-hour demand curve for a chosen season, day, and hour.",
)
def ml_predict(req: PredictRequest) -> dict:
    _ensure_loaded()
    if req.month not in (1, 7):
        raise HTTPException(
            status_code=400,
            detail="Month must be 1 (January) or 7 (July) based on Beijing 2025 training coverage.",
        )

    prediction = store.predict_hour(
        month=req.month,
        hour=req.hour,
        day_of_week=req.day_of_week,
        lag_1h_override=req.lag_1h_sessions,
        lag_24h_override=req.lag_24h_sessions,
    )

    curve_24h = [
        store.predict_hour(month=req.month, hour=h, day_of_week=req.day_of_week)
        for h in range(24)
    ]

    return {
        "prediction": prediction,
        "curve_24h": curve_24h,
        "best_model": store.model_metadata.get("best_model"),
    }


# ---------------------------------------------------------------------------
# India Map & Recommendations
# ---------------------------------------------------------------------------


@app.get(
    "/api/india/overview",
    tags=["India Map & Recommendations"],
    summary="Get India coverage summary",
    description="Returns total Indian charging stations, states covered, fast-charger counts, and filter lists.",
)
def india_overview() -> dict:
    _ensure_loaded()
    states = [s["state"] for s in store.india_states]
    operators = [o["operator"] for o in store.india_operators]
    power_tiers = [
        "Ultra-Fast (>60 kW)",
        "Fast DC (22-60 kW)",
        "Standard AC (<22 kW)",
        "Unspecified",
    ]
    return {
        "overview": store.india_overview,
        "states": store.india_states,
        "operators": store.india_operators,
        "filters": {
            "states": states,
            "operators": operators,
            "power_tiers": power_tiers,
        },
    }


@app.get(
    "/api/india/stations",
    tags=["India Map & Recommendations"],
    summary="Search and filter India stations",
    description="Returns verified coordinates and metadata for Indian charging stations filtered by state, operator, speed, or text.",
)
def india_stations(
    state: Optional[str] = Query(None),
    operator: Optional[str] = Query(None),
    power_tier: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(1500, ge=50, le=5000),
) -> dict:
    _ensure_loaded()
    items = store.india_stations

    if state and state != "ALL":
        items = [s for s in items if s.get("s") == state]
    if operator and operator != "ALL":
        items = [s for s in items if s.get("o") == operator]
    if power_tier and power_tier != "ALL":
        items = [s for s in items if s.get("pt") == power_tier]
    if search and search.strip():
        q = search.strip().lower()
        items = [
            s
            for s in items
            if q in (s.get("n") or "").lower()
            or q in (s.get("c") or "").lower()
            or q in (s.get("d") or "").lower()
            or q in (s.get("o") or "").lower()
        ]

    total_matching = len(items)
    if total_matching > limit:
        step = total_matching / limit
        sampled = [items[int(i * step)] for i in range(limit)]
    else:
        sampled = items

    return {
        "total_matching": total_matching,
        "returned_count": len(sampled),
        "is_sampled": total_matching > limit,
        "stations": sampled,
    }


@app.get(
    "/api/india/recommendations",
    tags=["India Map & Recommendations"],
    summary="Get India location recommendations",
    description="Returns prioritized Indian cities needing more fast chargers and areas with limited charging coverage.",
)
def india_recommendations(
    rec_type: str = Query("ALL"),
    state: str = Query("ALL"),
) -> dict:
    _ensure_loaded()
    recs = store.india_recommendations
    if rec_type != "ALL":
        recs = [r for r in recs if r.get("recommendation_type") == rec_type]
    if state != "ALL":
        recs = [r for r in recs if r.get("state") == state]
    return {
        "count": len(recs),
        "recommendations": recs,
        "methodology": {
            "fast_charger_hub_expansion": (
                "Identifies cities with >=15 stations and >=5 power-reported chargers "
                "where >=22 kW DC fast-charger share is below 40%."
            ),
            "coverage_gap_corridor": (
                "Identifies 0.25-degree (~27 km) grid cells with 1-3 stations and 0 fast DC "
                "chargers located adjacent to dense EV corridors (>=20 neighbor stations)."
            ),
        },
    }


# ---------------------------------------------------------------------------
# Optional Reference
# ---------------------------------------------------------------------------


@app.get(
    "/api/acn/summary",
    tags=["Optional Reference"],
    summary="Get optional Caltech ACN summary",
    description="Read-only summary of the incomplete Caltech ACN extract (kept optional).",
)
def acn_summary() -> dict:
    return store.get_acn_optional()
