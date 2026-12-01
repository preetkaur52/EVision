# EVision Technical Methodology

This document explains how EVision processes raw data, trains and evaluates Spark MLlib demand forecasting models, and computes geographic charging-location recommendations for India—without fabricating demand or coordinates.

---

## 1. Dataset Separation Principle

EVision intentionally uses **each dataset only for what it genuinely contains**:

| Dataset | Records | Purpose in EVision | Limitation |
|---|---:|---|---|
| **Beijing 2025** (`data/processed/beijing_2025/`) | 8,544,695 orders + 8,553 stations | Hourly/daily demand analytics, station utilization, and MLlib forecasting | Anonymized 1 km grid codes (`9891_4446`), no real lat/lng |
| **India Stations** (`data/raw/india_charging_stations.csv`) | 28,553 rows | Interactive Leaflet map, state/operator coverage, and geographic gap recommendations | Directory snapshot only—no charging session timestamps or kWh usage |
| **ACN Caltech** (`data/raw/acn_caltech_partial_15000.json`) | 14,999 sessions (optional) | Read-only campus reference benchmark via `/api/acn/summary` | Incomplete JSON extract ending 2019-01-01 |

> **Key rule:** EVision never predicts Indian station utilization using Beijing session counts, and never invents GPS coordinates for Beijing stations.

---

## 2. Stage 1: Beijing Data Cleaning & Aggregation (`BeijingAnalyticsJob.scala`)

1. **Union January & July 2025 Parquet files:** Combines `orders_2025-01_public.parquet` (2,137,234 rows) and `orders_2025-07_public.parquet` (6,407,461 rows) = **8,544,695** raw rows.
2. **Quality Filtering:**
   - Keeps `0 < total_elec_kwh <= 500` (removes `0 kWh` failed plug-ins and corrupted meter spikes such as a `328,047.62 kWh` anomaly in January).
   - Keeps `0 < duration_min <= 1440` (at most 24 hours).
   - Result: **8,509,304** verified sessions (`35,391` removed, ~0.41%).
3. **Feature Translation & Enrichment:**
   - Maps Chinese equipment labels (`直流设备` → `DC Fast`, `交流设备` → `AC Slow`).
   - Maps Chinese construction site labels (e.g., `居住区`/`居民区` → `Residential Area`, `公共机构` → `Public Institution`, `交通枢纽` → `Transit Hub`).
   - Extracts `hour_of_day` (`0–23`), `day_of_week`, and `is_weekend`.

---

## 3. Stage 2: Hourly Demand Prediction (`DemandPredictionJob.scala`)

### 3.1 Time-Series Aggregation
Cleaned sessions are aggregated into a complete `62 days × 24 hours = 1,488` hourly grid across January 1–31 and July 1–31, 2025. Each row represents the city-wide charging session count in that clock hour (`label = session_count`).

### 3.2 Feature Engineering (No Data Leakage)
Using Spark SQL `Window` functions partitioned by `month_num` and ordered chronologically:
- `hour_d`: Raw hour of day (`0–23`).
- `hour_sin`, `hour_cos`: Cyclical encoding (`sin(2π·hour/24)`, `cos(2π·hour/24)`) so `23:00` and `00:00` remain mathematically adjacent.
- `day_of_week_d`, `is_weekend_d`: Calendar day indicators.
- `is_july`: Seasonal indicator (`1.0` for July summer peak, `0.0` for January winter).
- `lag_1h`: Sessions in the previous hour (`t - 1`).
- `lag_24h`: Sessions at the exact same hour yesterday (`t - 24`).
- `rolling_3h_avg`: Average of `t - 1`, `t - 2`, and `t - 3` (strictly past values).

After dropping the first 24 warm-up hours of each month (`lag_24h` null), **1,440 complete hourly records** remain.

### 3.3 Chronological Train / Test Split
Instead of random shuffling (which leaks future hours into training), EVision splits chronologically within both months:
- **Training set (`1,104` hours):** Days `2–24` of January and July 2025.
- **Held-out Test set (`336` hours):** Final week (`Days 25–31`) of both January and July 2025.

### 3.4 Models & Observed Evaluation Results
Three Spark MLlib regressors are trained on the exact same `VectorAssembler` feature vector:
1. **Linear Regression** (`maxIter=100`, `regParam=0.1`): RMSE = `1328.37`, MAE = `839.57`, R² = `0.8801`, MAPE = `55.42%`
2. **Random Forest Regressor** (`numTrees=80`, `maxDepth=8`): **RMSE = `1062.87`, MAE = `667.46`, R² = `0.9232`, MAPE = `34.97%`** *(Selected Best Model)*
3. **Gradient-Boosted Trees (GBT)** (`maxIter=60`, `maxDepth=5`): RMSE = `1281.50`, MAE = `766.98`, R² = `0.8884`, MAPE = `37.07%`

**Why is Random Forest strongest?** Tree ensembles capture non-linear overnight spikes (`23:00`) and the ~3× seasonal volume shift between January and July. Notice also that July's test week (`Jul 25–31`) achieves **11.66% MAPE**, whereas January's test week (`Jan 25–31`) coincides with Chinese New Year travel/holiday shifts, making percentage error higher (`58.28% MAPE`) despite strong correlation (`R² = 0.8803`).

---

## 4. Stage 3: India Geographic Coverage & Recommendations (`IndiaGeoAnalysisJob.scala`)

1. **Parsing & Standardization:**
   - Reads `india_charging_stations.csv` with Spark `multiLine=true` and `try_cast` to safely handle quoted multiline addresses.
   - Standardizes state spellings (e.g., `Arunanchal Pradesh` → `Arunachal Pradesh`, `Tamilnadu` → `Tamil Nadu`, merges `Dadara & Nagar Havelli` / `Daman & Diu`).
   - Decodes character-piped `access` strings (`P|u|b|l|i|c` → `Public`) while preserving numeric codes (`10`, `20`).
   - Deduplicates exact `(name, address, lat, lng)` duplicates (`28,553` → `28,551` stations).

2. **Two-Track Recommendation Scoring (0–100 Scale):**
   - **Track 1 — Fast-Charger Hub Expansion:** Filters cities with `≥15` mapped stations and `≥5` power-reported chargers where Fast DC (`≥22 kW`) share is `<40%`. Combines fast-DC deficit (`100 - fast_dc_share_pct`), log-scaled existing cluster size, and `0.1°` micro-grid spread. Surfaces major cities like **Mumbai** (522 stations, 26.6% fast DC) and **Gurgaon** (153 stations, 27.7% fast DC) that have large slow-AC footprints needing DC fast hubs.
   - **Track 2 — Coverage Gap Corridor (0.25° ≈ 27 km Grid):** Bins India into `0.25° × 0.25°` spatial cells. Flags sparse cells (`1–3` stations, `0` fast DC chargers) whose 8 adjacent neighbor cells contain `≥20` stations—pinpointing corridor/peri-urban gaps right beside active EV clusters.
