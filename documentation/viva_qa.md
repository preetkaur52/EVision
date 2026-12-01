# EVision — BCA Project Viva Preparation Guide

Short, clear answers you can use to explain every layer of EVision during your viva or demo.

---

### Q1. What is EVision and what problem does it solve?
**Answer:** EVision is an EV Charging Demand Prediction and Location Recommendation System. It answers two real-world questions for EV infrastructure planners:
1. **When will EV charging demand peak?** (Solved using **8.54 million** real Beijing 2025 charging transactions and **Spark MLlib** regression models.)
2. **Where should new or faster charging stations be built in India?** (Solved using **28,553** real Indian charging station records and spatial grid / fast-charger gap analysis.)

---

### Q2. Why did you use two different datasets (Beijing and India) instead of one?
**Answer:** The India dataset (`india_charging_stations.csv`) is a static directory of station coordinates, operators, and power ratings—it does **not** have charging timestamps or kWh usage, so it cannot train a demand prediction model. Conversely, the Beijing 2025 Parquet dataset has **8.54 million** timestamped charging sessions and kWh totals, but its locations are anonymized 1 km grid IDs (`9891_4446`) without real GPS latitude/longitude. Using each dataset for what it actually supports keeps our results 100% honest and avoids fabricating data.

---

### Q3. Why was the ACN Caltech dataset kept optional?
**Answer:** As documented in `documentation/data_quality_report.md`, `acn_caltech_partial_15000.json` is an incomplete/truncated JSON extract covering only 54 chargers at one campus up to January 1, 2019. So we exposed it as a small optional reference endpoint (`/api/acn/summary`) while using Beijing 2025 as our primary demand and ML dataset.

---

### Q4. Why did you use Apache Spark 4.3.0 with Scala instead of just pandas?
**Answer:** The Beijing dataset has **8.54 million rows** across Parquet files. Apache Spark processes Parquet columnar data in parallel across CPU cores (`local[*]`), performs fast aggregations and window-function feature engineering, and trains **Spark MLlib** models (`LinearRegression`, `RandomForestRegressor`, `GBTRegressor`) inside the same unified JVM pipeline (`EVisionPipeline.scala`).

---

### Q5. What data cleaning did you perform on the Beijing and India datasets?
**Answer:**
- **Beijing (`BeijingAnalyticsJob.scala`):** Removed `35,391` invalid rows (0 kWh failed attempts and extreme meter errors like a `328,047.62 kWh` reading in Jan 2025) by filtering `0 < total_elec_kwh <= 500` and `0 < duration_min <= 1440`, leaving **8,509,304** clean sessions.
- **India (`IndiaGeoAnalysisJob.scala`):** Enabled `multiLine=true` CSV parsing and `try_cast` for numeric coordinates/power, standardized misspelled state names (e.g. `Arunanchal Pradesh` → `Arunachal Pradesh`), decoded pipe-separated strings like `P|u|b|l|i|c` → `Public`, and removed `2` exact duplicate rows (`28,553` → `28,551`).

---

### Q6. Explain your MLlib features and how you avoided data leakage.
**Answer:** We aggregated sessions into `1,488` hourly buckets (62 days × 24 hours). We engineered:
- **Cyclical time features:** `hour_sin` and `hour_cos` (so hour 23 and hour 0 are close), `day_of_week`, `is_weekend`, and `is_july` (winter vs summer).
- **Past-only lag features:** `lag_1h` (previous hour), `lag_24h` (same hour yesterday), and `rolling_3h_avg` (average of past 3 hours).
- **No leakage:** We used a **chronological split** within both months—training on **days 2–24** (`1,104` hours) and testing strictly on the unseen final week **days 25–31** (`336` hours).

---

### Q7. Which MLlib model performed best and what were the metrics?
**Answer:** **Random Forest Regressor** (80 trees, maxDepth=8) performed best on the 336 unseen test hours:
- **R²:** `0.9232` (explains 92.3% of hourly demand variance)
- **RMSE:** `1062.87` sessions/hr | **MAE:** `667.46` sessions/hr
- **Comparison:** Outperformed Gradient-Boosted Trees (`R² = 0.8884`) and Linear Regression (`R² = 0.8801`).
- **Seasonal insight:** In July's test week, MAPE was just **11.66%**, while January's final week (Jan 25–31, 2025) coincided with Chinese New Year holiday drops, increasing January percentage error.

---

### Q8. How does the India Location Recommendation engine work?
**Answer:** It runs two transparent, rule-based spatial analyses in Spark SQL:
1. **Fast-Charger Hub Expansion:** Finds cities with `≥15` existing stations where `<40%` of power-reported chargers are `≥22 kW` DC fast chargers (e.g., Mumbai with 522 stations but only 26.6% DC fast).
2. **Coverage Gap Corridors:** Divides India into `0.25° × 0.25°` (~27 km) grid cells and finds cells with only `1–3` stations and `0` fast DC chargers that sit directly next to busy corridors (`≥20` stations in neighboring cells).

---

### Q9. How do the Backend and Frontend communicate?
**Answer:** Spark exports clean JSON summaries into `outputs/` and `models/model_metadata.json`. The **Python FastAPI** backend (`backend/main.py`) loads these outputs into memory at startup and exposes REST APIs (`/api/beijing/*`, `/api/ml/*`, `/api/india/*`). The **React + TypeScript** frontend fetches these APIs via Vite's `/api` proxy and renders interactive charts (**Recharts**) and maps (**React Leaflet**).

---

### Q10. Why did you write JSON via Java NIO in Spark instead of `df.write.json()`?
**Answer:** On Windows without Hadoop `winutils.exe`, Spark's Hadoop `FileOutputCommitter` throws `HADOOP_HOME` / `NativeIO` errors when writing files. Collecting the small aggregated Spark summary DataFrames and writing single clean JSON files via `java.nio.file.Files.writeString` works reliably on Windows and gives FastAPI clean single-file JSONs.
