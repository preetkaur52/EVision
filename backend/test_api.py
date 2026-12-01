from fastapi.testclient import TestClient
from main import app


def test_health_endpoint():
    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200
        h = r.json()
        assert h["status"] == "ok"
        assert h["beijing_cleaned_transactions"] == 8_509_304
        assert h["india_unique_stations"] == 28_551
        assert h["spark_version"] == "4.3.0"

        docs = client.get("/docs")
        assert docs.status_code == 200
        assert "EVision" in docs.text
        assert "evision-banner" in docs.text


def test_beijing_analytics_endpoints():
    with TestClient(app) as client:
        ov = client.get("/api/beijing/overview")
        assert ov.status_code == 200
        assert ov.json()["summary"]["raw_transactions"] == 8_544_695
        assert len(ov.json()["equipment_breakdown"]) == 3

        h_all = client.get("/api/beijing/hourly?month=ALL")
        assert h_all.status_code == 200
        assert len(h_all.json()["hourly"]) == 24
        assert len(h_all.json()["weekday_weekend"]) == 48

        d_jul = client.get("/api/beijing/daily?month=2025-07")
        assert d_jul.status_code == 200
        assert len(d_jul.json()["daily"]) == 31

        st = client.get("/api/beijing/stations")
        assert st.status_code == 200
        assert len(st.json()["top_stations"]) == 50
        assert len(st.json()["power_tiers"]) == 5


def test_ml_evaluation_and_prediction():
    with TestClient(app) as client:
        ev = client.get("/api/ml/evaluation")
        assert ev.status_code == 200
        models = ev.json()["models"]
        assert len(models) == 3
        best = [m for m in models if m["is_best"]]
        assert len(best) == 1
        assert best[0]["r2"] > 0.9

        preds = client.get("/api/ml/predictions?month=ALL")
        assert preds.status_code == 200
        assert len(preds.json()["predictions"]) == 336

        sim = client.post(
            "/api/ml/predict",
            json={"month": 7, "hour": 18, "day_of_week": 2},
        )
        assert sim.status_code == 200
        body = sim.json()
        assert body["prediction"]["predicted_sessions_primary"] > 0
        assert len(body["curve_24h"]) == 24

        bad = client.post(
            "/api/ml/predict",
            json={"month": 4, "hour": 18, "day_of_week": 2},
        )
        assert bad.status_code == 400


def test_india_endpoints_and_optional_acn():
    with TestClient(app) as client:
        ov = client.get("/api/india/overview")
        assert ov.status_code == 200
        assert ov.json()["overview"]["raw_rows"] == 28_553
        assert ov.json()["overview"]["unique_stations"] == 28_551

        st = client.get("/api/india/stations?state=Karnataka&limit=500")
        assert st.status_code == 200
        assert st.json()["total_matching"] > 2000
        assert len(st.json()["stations"]) == 500

        recs = client.get("/api/india/recommendations")
        assert recs.status_code == 200
        assert recs.json()["count"] == 32

        acn = client.get("/api/acn/summary")
        assert acn.status_code == 200
        assert acn.json()["available"] is True
        assert acn.json()["sessions_recovered"] == 14_999
