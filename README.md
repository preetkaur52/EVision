##  Live Project Links

- **Frontend (Live Website):** https://e-vision-lyart.vercel.app/
- **Backend (FastAPI API Documentation):** https://evision-backend-1v0j.onrender.com/docs

---


# EVision — EV Charging Demand Prediction & Location Recommendation System

EVision is a full-stack big-data analytics and machine learning web application built with **Apache Spark 4.3.0 (Scala 2.13.18)**, **Spark MLlib**, **Python FastAPI**, and **React + TypeScript + Tailwind CSS + Recharts + React Leaflet**.

It solves two complementary problems using real-world, verified datasets without fabricating any metrics or coordinates:
1. **Charging Demand Analytics & Hourly Prediction (Beijing 2025):** Processes **8,544,695** raw charging transactions (**8,509,304** verified after cleaning) across **8,553** public stations (January & July 2025) to analyze hourly/daily load patterns and train Spark MLlib regression models for hourly demand forecasting.
2. **Geographic Coverage & Expansion Recommendations (India):** Analyzes **28,553** raw charging station records (**28,551** unique stations across **34** States/UTs and **4,307** cities) to build an interactive map and rank expansion locations based on DC fast-charger deficits and 27 km spatial grid coverage gaps.

---

## Project Architecture

```
EVision/
├── data/
│   ├── raw/
│   │   ├── india_charging_stations.csv         # 28,553 Indian charging stations
│   │   └── acn_caltech_partial_15000.json      # Optional partial Caltech extract (14,999 rows)
│   └── processed/beijing_2025/
│       ├── orders_2025-01_public.parquet       # 2,137,234 Jan 2025 sessions
│       ├── orders_2025-07_public.parquet       # 6,407,461 Jul 2025 sessions
│       └── stations_public.parquet             # 8,553 Beijing stations
├── spark-scala/
│   ├── build.sbt                               # Spark 4.3.0 + MLlib + Scala 2.13.18
│   └── src/main/scala/com/evision/
│       ├── SparkUtils.scala                    # Shared SparkSession & JSON output writer
│       ├── BeijingAnalyticsJob.scala           # Stage 1: Beijing demand & station analytics
│       ├── DemandPredictionJob.scala           # Stage 2: Spark MLlib training & evaluation
│       ├── IndiaGeoAnalysisJob.scala           # Stage 3: India map & gap recommendations
│       ├── EVisionPipeline.scala               # Unified runner for all 3 stages
│       ├── BeijingInspect.scala                # Initial schema inspection utility
│       └── TestSpark.scala                     # Local Spark verification test
├── outputs/
│   ├── beijing/                                # Aggregated Beijing demand & station JSONs
│   ├── ml/                                     # MLlib metrics, predictions, feature importances
│   └── india/                                  # India overview, states, operators, recommendations
├── models/
│   └── model_metadata.json                     # Trained model metadata & LR coefficients
├── backend/
│   ├── main.py                                 # FastAPI REST API
│   ├── data_store.py                           # In-memory store & Spark LR/slot predictor
│   ├── schemas.py                              # Pydantic request models
│   ├── acn_optional.py                         # Optional read-only Caltech ACN summary
│   ├── test_api.py                             # Pytest API integration tests
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── App.tsx                             # Main 5-tab analytics dashboard shell
│   │   ├── api.ts                              # Typed API client
│   │   ├── types.ts                            # TypeScript interfaces
│   │   └── components/
│   │       ├── OverviewTab.tsx                 # Beijing KPIs, hourly/daily & equipment charts
│   │       ├── DemandPredictionTab.tsx         # MLlib evaluation + interactive forecaster
│   │       ├── StationAnalysisTab.tsx          # Site categories, power tiers & top 50 stations
│   │       ├── IndiaMapTab.tsx                 # Interactive Leaflet map + filters + state/op charts
│   │       └── RecommendationsTab.tsx          # Ranked expansion map & rationale table
│   └── package.json
└── documentation/
    ├── data_quality_report.md                  # Raw dataset audit
    ├── methodology.md                          # Cleaning, MLlib & spatial scoring methodology
    └── viva_qa.md                              # BCA viva preparation guide (Q&A)
```

---

## Verified Results Summary

### Beijing 2025 Analytics (`BeijingAnalyticsJob`)
- **Raw transactions:** `8,544,695` (`2,137,234` in Jan 2025 + `6,407,461` in Jul 2025)
- **Cleaned transactions:** `8,509,304` (`35,391` zero-kWh / >500 kWh outlier rows removed)
- **Total electricity delivered:** `235,944,463.09 kWh` (`235.94 GWh`), avg `27.73 kWh/session`, avg duration `60.55 min`
- **Peak demand hour:** `23:00` (`661,787` sessions) driven by overnight off-peak charging
- **Equipment share:** DC Fast `91.69%` vs AC Slow `8.29%`

### Spark MLlib Hourly Demand Prediction (`DemandPredictionJob`)
Trained on `1,104` hours (days 2–24 of Jan & Jul 2025) and evaluated strictly on `336` unseen test hours (days 25–31):
| Model | RMSE | MAE | R² | MAPE |
|---|---:|---:|---:|---:|
| **Random Forest Regressor** (Best) | **1062.87** | **667.46** | **0.9232** | **34.97%** |
| Gradient-Boosted Trees (GBT) | 1281.50 | 766.98 | 0.8884 | 37.07% |
| Linear Regression | 1328.37 | 839.57 | 0.8801 | 55.42% |

- July 2025 test week (`Jul 25–31`) achieves **11.66% MAPE** (`R² = 0.8607`); January (`Jan 25–31`) has higher percentage error (`58.28% MAPE`, `R² = 0.8803`) because Chinese New Year week causes sharp demand drops relative to earlier January days.

### India Charging Coverage & Recommendations (`IndiaGeoAnalysisJob`)
- **Stations:** `28,553` raw rows → `28,551` deduplicated valid stations across **34 States/UTs**, **4,307 cities**, **706 districts**, and **233 operators**
- **Power capacity:** `8,843` Fast DC stations (≥22 kW, `63.38%` of `13,953` power-reported stations), `978` Ultra-Fast (>60 kW), avg max power `33.32 kW`
- **Recommendations:** `32` prioritized expansion targets (`Fast-Charger Hub Expansion` cities such as Mumbai and Gurgaon + `Coverage Gap Corridor` 27 km spatial grid cells)

---

## How to Run

### 1. Run Apache Spark + Scala Pipeline (optional if `outputs/` already exists)
```powershell
cd spark-scala
sbt "runMain com.evision.EVisionPipeline"
```
Individual jobs can also be run via `BeijingAnalyticsJob`, `DemandPredictionJob`, or `IndiaGeoAnalysisJob`.

### 2. Run Python FastAPI Backend
```powershell
cd backend
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```
API docs are available at `http://127.0.0.1:8000/docs`.
To run backend tests:
```powershell
cd backend
pytest -v -p no:cacheprovider
```

### 3. Run React + Vite Frontend
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser (Vite proxies `/api` requests automatically to `http://127.0.0.1:8000`).
