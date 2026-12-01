export interface OverviewSummary {
  raw_transactions: number;
  cleaned_transactions: number;
  filtered_out_transactions: number;
  jan_raw_transactions: number;
  jul_raw_transactions: number;
  jan_cleaned_transactions: number;
  jul_cleaned_transactions: number;
  total_stations_catalog: number;
  active_stations: number;
  total_elec_kwh: number;
  avg_kwh_per_session: number;
  avg_duration_min: number;
  total_revenue_cny: number;
  peak_hour: number;
  peak_hour_sessions: number;
  dc_sessions: number;
  ac_sessions: number;
  dc_share_pct: number;
  ac_share_pct: number;
}

export interface EquipmentItem {
  equipment_type: string;
  session_count: number;
  share_pct: number;
  total_elec_kwh: number;
  avg_kwh_per_session: number;
  avg_duration_min: number;
  avg_power_kw: number | null;
  total_revenue_cny: number;
}

export interface HourlyDemandPoint {
  month_tag: string;
  hour: number;
  session_count: number;
  avg_daily_sessions_in_hour: number;
  total_elec_kwh: number;
  avg_kwh_per_session: number;
  avg_duration_min: number;
  avg_power_kw: number;
  dc_sessions: number;
  ac_sessions: number;
}

export interface WeekdayWeekendPoint {
  day_type: string;
  hour: number;
  session_count: number;
  avg_sessions_per_day_hour: number;
  avg_kwh_per_day_hour: number;
  avg_duration_min: number;
}

export interface DailyDemandPoint {
  date: string;
  month_tag: string;
  day_name: string;
  is_weekend: boolean;
  session_count: number;
  total_elec_kwh: number;
  avg_kwh_per_session: number;
  avg_duration_min: number;
  total_revenue_cny: number;
  active_stations: number;
}

export interface StationSiteType {
  site_type_en: string;
  station_count: number;
  total_power_kw: number;
  total_guns: number;
  total_dc_guns: number;
  total_ac_guns: number;
  total_sessions: number;
  total_elec_kwh: number;
  avg_sessions_per_station: number;
  avg_kwh_per_session: number;
}

export interface PowerTierStat {
  power_tier: string;
  station_count: number;
  total_sessions: number;
  total_elec_kwh: number;
  avg_station_power_kw: number;
  avg_sessions_per_station: number;
}

export interface TopStation {
  station_id: string;
  site_type_en: string;
  geocoding: string;
  station_total_power_kw: number;
  piles_num: number;
  charging_gun_num: number;
  dc_charging_gun_num: number;
  ac_charging_gun_num: number;
  total_sessions: number;
  total_elec_kwh: number;
  avg_kwh_per_session: number;
  avg_duration_min: number;
  total_revenue_cny: number;
  kwh_per_kw_capacity: number;
}

export interface ModelMetric {
  model_name: string;
  description: string;
  rmse: number;
  mae: number;
  r2: number;
  mape_pct: number;
  is_best: boolean;
  train_hours: number;
  test_hours: number;
}

export interface SeasonalMetric {
  segment: string;
  month_tag: string;
  rmse: number;
  mae: number;
  r2: number;
  mape_pct: number;
}

export interface FeatureImportanceItem {
  feature_key: string;
  feature_label: string;
  rf_importance_pct: number;
  gbt_importance_pct: number;
  lr_coefficient: number;
}

export interface ActualVsPredictedPoint {
  date: string;
  month_tag: string;
  hour: number;
  day_name: string;
  is_weekend: boolean;
  actual_sessions: number;
  actual_kwh: number;
  lr_pred: number;
  rf_pred: number;
  gbt_pred: number;
  best_pred: number;
  error_sessions: number;
}

export interface PredictResponse {
  prediction: {
    month: number;
    month_label: string;
    hour: number;
    day_of_week: number;
    is_weekend: boolean;
    predicted_sessions_primary: number;
    predicted_sessions_lr: number;
    predicted_sessions_rf: number;
    predicted_sessions_gbt: number;
    estimated_energy_kwh: number;
    avg_kwh_per_session: number;
    historical_avg_sessions: number;
    historical_min_sessions: number;
    historical_max_sessions: number;
    inputs_used: {
      lag_1h: number;
      lag_24h: number;
      rolling_3h_avg: number;
      custom_lag_applied: boolean;
    };
  };
  curve_24h: Array<{
    hour: number;
    predicted_sessions_primary: number;
    predicted_sessions_lr: number;
    historical_avg_sessions: number;
  }>;
  best_model: string;
}

export interface IndiaOverview {
  raw_rows: number;
  unique_stations: number;
  exact_duplicates_removed: number;
  states_covered: number;
  cities_covered: number;
  districts_covered: number;
  operators_count: number;
  stations_with_power_data: number;
  fast_dc_stations: number;
  ultra_fast_stations: number;
  avg_max_power_kw: number;
  reported_charging_points: number;
  fast_dc_share_of_known_pct: number;
}

export interface IndiaStateStat {
  state: string;
  station_count: number;
  share_pct: number;
  unique_cities: number;
  unique_districts: number;
  active_grid_cells: number;
  fast_dc_count: number;
  fast_dc_pct: number;
  avg_power_kw: number | null;
  top_operator: string | null;
  centroid_lat: number;
  centroid_lng: number;
}

export interface IndiaOperatorStat {
  operator: string;
  station_count: number;
  share_pct: number;
  states_present: number;
  fast_dc_count: number;
  avg_power_kw: number | null;
}

export interface IndiaStationCompact {
  n: string; // name
  o: string; // operator
  s: string; // state
  c: string; // city
  d: string; // district
  la: number; // lat
  ln: number; // lng
  p: number | null; // max_power_kw
  cn: string; // connectors
  ac: string; // access_clean
  pt: string; // power_tier
}

export interface IndiaRecommendation {
  rank: number;
  location_name: string;
  state: string;
  lat: number;
  lng: number;
  existing_stations: number;
  fast_dc_stations: number;
  fast_dc_share_pct: number;
  neighbor_stations: number;
  priority_score: number;
  recommendation_type: string;
  rationale: string;
}
