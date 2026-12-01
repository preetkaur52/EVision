import type {
  ActualVsPredictedPoint,
  DailyDemandPoint,
  EquipmentItem,
  FeatureImportanceItem,
  HourlyDemandPoint,
  IndiaOperatorStat,
  IndiaOverview,
  IndiaRecommendation,
  IndiaStateStat,
  IndiaStationCompact,
  ModelMetric,
  OverviewSummary,
  PowerTierStat,
  PredictResponse,
  SeasonalMetric,
  StationSiteType,
  TopStation,
  WeekdayWeekendPoint,
} from "./types";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`API error (${res.status}): ${msg}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () =>
    fetchJson<{
      status: string;
      beijing_cleaned_transactions: number;
      india_unique_stations: number;
      best_ml_model: string;
      spark_version: string;
    }>("/health"),

  getBeijingOverview: () =>
    fetchJson<{
      summary: OverviewSummary;
      equipment_breakdown: EquipmentItem[];
    }>("/beijing/overview"),

  getBeijingHourly: (month: string) =>
    fetchJson<{
      month: string;
      hourly: HourlyDemandPoint[];
      weekday_weekend: WeekdayWeekendPoint[];
    }>(`/beijing/hourly?month=${encodeURIComponent(month)}`),

  getBeijingDaily: (month: string) =>
    fetchJson<{
      month: string;
      daily: DailyDemandPoint[];
    }>(`/beijing/daily?month=${encodeURIComponent(month)}`),

  getBeijingStations: () =>
    fetchJson<{
      site_types: StationSiteType[];
      power_tiers: PowerTierStat[];
      top_stations: TopStation[];
    }>("/beijing/stations"),

  getMlEvaluation: () =>
    fetchJson<{
      metadata: Record<string, unknown>;
      models: ModelMetric[];
      seasonal: SeasonalMetric[];
      feature_importance: FeatureImportanceItem[];
    }>("/ml/evaluation"),

  getMlPredictions: (month: string) =>
    fetchJson<{
      month: string;
      predictions: ActualVsPredictedPoint[];
    }>(`/ml/predictions?month=${encodeURIComponent(month)}`),

  predictDemand: (payload: {
    month: number;
    hour: number;
    day_of_week: number;
    lag_1h_sessions?: number | null;
    lag_24h_sessions?: number | null;
  }) =>
    fetchJson<PredictResponse>("/ml/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  getIndiaOverview: () =>
    fetchJson<{
      overview: IndiaOverview;
      states: IndiaStateStat[];
      operators: IndiaOperatorStat[];
      filters: {
        states: string[];
        operators: string[];
        power_tiers: string[];
      };
    }>("/india/overview"),

  getIndiaStations: (params: {
    state?: string;
    operator?: string;
    power_tier?: string;
    search?: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.state && params.state !== "ALL") qs.set("state", params.state);
    if (params.operator && params.operator !== "ALL")
      qs.set("operator", params.operator);
    if (params.power_tier && params.power_tier !== "ALL")
      qs.set("power_tier", params.power_tier);
    if (params.search && params.search.trim())
      qs.set("search", params.search.trim());
    if (params.limit) qs.set("limit", String(params.limit));
    return fetchJson<{
      total_matching: number;
      returned_count: number;
      is_sampled: boolean;
      stations: IndiaStationCompact[];
    }>(`/india/stations?${qs.toString()}`);
  },

  getIndiaRecommendations: (recType = "ALL", state = "ALL") =>
    fetchJson<{
      count: number;
      recommendations: IndiaRecommendation[];
      methodology: Record<string, string>;
    }>(
      `/india/recommendations?rec_type=${encodeURIComponent(
        recType
      )}&state=${encodeURIComponent(state)}`
    ),

  getAcnOptional: () =>
    fetchJson<{
      available: boolean;
      status: string;
      site?: string;
      timezone?: string;
      sessions_recovered?: number;
      unique_stations?: number;
      total_kwh_delivered?: number;
      avg_kwh_per_session?: number;
      date_range_local?: { start: string; end: string };
      note: string;
      hourly_profile?: Array<{ hour: number; session_count: number }>;
    }>("/acn/summary"),
};
