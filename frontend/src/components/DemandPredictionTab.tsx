import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Info, RotateCw } from "lucide-react";
import { api } from "../api";
import {
  ANIMATION_MS,
  CHART,
  axisProps,
  formatNumber,
  hourLabel,
  tooltipLabelStyle,
  tooltipStyle,
} from "../chartTheme";
import type {
  ActualVsPredictedPoint,
  FeatureImportanceItem,
  ModelMetric,
  PredictResponse,
  SeasonalMetric,
} from "../types";
import {
  Badge,
  ChartSkeleton,
  DataUnavailable,
  Disclosure,
  Legend,
  PageHeader,
  Panel,
  Segmented,
  cx,
} from "./ui";

/** Spark day_of_week convention: 1 = Sunday … 7 = Saturday. */
const DAYS = [
  { value: 2, short: "Mon", long: "Monday" },
  { value: 3, short: "Tue", long: "Tuesday" },
  { value: 4, short: "Wed", long: "Wednesday" },
  { value: 5, short: "Thu", long: "Thursday" },
  { value: 6, short: "Fri", long: "Friday" },
  { value: 7, short: "Sat", long: "Saturday" },
  { value: 1, short: "Sun", long: "Sunday" },
];

const PATTERNS = [
  { value: 1, label: "January pattern" },
  { value: 7, label: "July pattern" },
] as const;

function suggestedPattern(monthIndex0: number): 1 | 7 {
  // Oct–Mar → winter (January) profile; Apr–Sep → summer (July) profile.
  return monthIndex0 >= 3 && monthIndex0 <= 8 ? 7 : 1;
}

export const DemandPredictionTab: React.FC = () => {
  const [models, setModels] = useState<ModelMetric[]>([]);
  const [seasonal, setSeasonal] = useState<SeasonalMetric[]>([]);
  const [features, setFeatures] = useState<FeatureImportanceItem[]>([]);
  const [evalError, setEvalError] = useState(false);
  const [testMonth, setTestMonth] = useState<"2025-07" | "2025-01">("2025-07");
  const [predictions, setPredictions] = useState<ActualVsPredictedPoint[]>([]);
  const [showModelDetails, setShowModelDetails] = useState(false);

  const [date, setDate] = useState("");
  const [simMonth, setSimMonth] = useState<number>(7);
  const [simDay, setSimDay] = useState<number>(2);
  const [simHour, setSimHour] = useState<number>(18);
  const [customLag1h, setCustomLag1h] = useState<string>("");
  const [simResult, setSimResult] = useState<PredictResponse | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    api
      .getMlEvaluation()
      .then((res) => {
        setModels(res.models);
        setSeasonal(res.seasonal);
        setFeatures(res.feature_importance);
      })
      .catch(() => setEvalError(true));
  }, []);

  useEffect(() => {
    if (!showModelDetails) return;
    api
      .getMlPredictions(testMonth)
      .then((res) => setPredictions(res.predictions))
      .catch(() => setPredictions([]));
  }, [testMonth, showModelDetails]);

  const runForecast = (m = simMonth, h = simHour, d = simDay, lagStr = customLag1h) => {
    const id = ++requestId.current;
    setSimLoading(true);
    const parsedLag =
      lagStr.trim() !== "" && !Number.isNaN(Number(lagStr)) ? Number(lagStr) : null;
    api
      .predictDemand({ month: m, hour: h, day_of_week: d, lag_1h_sessions: parsedLag })
      .then((res) => {
        if (id !== requestId.current) return;
        setSimResult(res);
        setSimError(null);
        setSimLoading(false);
      })
      .catch((err) => {
        if (id !== requestId.current) return;
        setSimError(err.message);
        setSimLoading(false);
      });
  };

  // Re-run on scenario changes (debounced for the hour slider).
  useEffect(() => {
    const t = setTimeout(() => runForecast(simMonth, simHour, simDay, customLag1h), 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simMonth, simHour, simDay]);

  const onDateChange = (value: string) => {
    setDate(value);
    if (!value) return;
    const [y, mo, da] = value.split("-").map(Number);
    const dt = new Date(y, mo - 1, da);
    setSimDay(dt.getDay() + 1);
    setSimMonth(suggestedPattern(mo - 1));
  };

  const bestModel = models.find((m) => m.is_best);
  const bestName = simResult?.best_model ?? bestModel?.model_name ?? "Best model";
  const selectedDay = DAYS.find((d) => d.value === simDay);
  const isWeekend = simDay === 1 || simDay === 7;

  const curve = useMemo(
    () => simResult?.curve_24h.map((c) => ({ ...c, hourLabel: hourLabel(c.hour) })) ?? [],
    [simResult]
  );
  const selectedPoint = curve.find((c) => c.hour === simHour);

  const chartSeries = useMemo(
    () =>
      predictions.map((p) => ({
        ...p,
        label: `${p.date.slice(5)} ${String(p.hour).padStart(2, "0")}h`,
      })),
    [predictions]
  );

  const p = simResult?.prediction;
  const vsHistorical =
    p && p.historical_avg_sessions > 0
      ? Math.round(((p.predicted_sessions_primary - p.historical_avg_sessions) / p.historical_avg_sessions) * 100)
      : null;

  const formattedDate = date
    ? new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Forecasting"
        title="Demand prediction"
        description="Estimate how many charging sessions start in a given hour, using patterns learned from Beijing charging transactions in January and July 2025."
        actions={
          bestModel ? (
            <div className="flex items-center gap-3 rounded-md border border-line bg-surface px-3.5 py-2 shadow-soft">
              <span className="h-2 w-2 rounded-full bg-sage-deep" aria-hidden="true" />
              <div className="text-sm leading-tight">
                <p className="text-[11px] text-ink-muted">Selected model</p>
                <p className="font-semibold text-ink">{bestModel.model_name}</p>
              </div>
              <span className="tabular ml-2 border-l border-line pl-3 text-sm text-ink-soft">R² {bestModel.r2}</span>
            </div>
          ) : undefined
        }
      />

      <section aria-labelledby="forecaster-heading" className="overflow-hidden rounded-lg border border-line bg-surface shadow-lift">
        <h2 id="forecaster-heading" className="sr-only">
          Demand forecaster
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-6 border-b border-line p-6 lg:col-span-5 lg:border-b-0 lg:border-r sm:p-8">
            <div>
              <label htmlFor="forecast-date" className="mb-1.5 block text-xs font-medium text-ink-soft">
                Date <span className="font-normal text-ink-muted">(optional — sets the day and closest pattern)</span>
              </label>
              <input
                id="forecast-date"
                type="date"
                value={date}
                onChange={(e) => onDateChange(e.target.value)}
                className="field w-full"
              />
            </div>

            <fieldset>
              <legend className="mb-1.5 text-xs font-medium text-ink-soft">Day of week</legend>
              <div className="grid grid-cols-7 gap-1 rounded-md border border-line bg-canvas p-0.5">
                {DAYS.map((d) => {
                  const active = d.value === simDay;
                  return (
                    <button
                      key={d.value}
                      type="button"
                      aria-pressed={active}
                      aria-label={d.long}
                      onClick={() => {
                        setSimDay(d.value);
                        setDate("");
                      }}
                      className={cx(
                        "rounded-[5px] py-1.5 text-xs font-medium transition-all",
                        active ? "bg-forest text-canvas shadow-soft" : "text-ink-muted hover:bg-surface hover:text-ink"
                      )}
                    >
                      {d.short}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <label htmlFor="forecast-hour" className="text-xs font-medium text-ink-soft">
                  Hour of day
                </label>
                <span className="tabular font-display text-2xl text-ink">{hourLabel(simHour)}</span>
              </div>
              <input
                id="forecast-hour"
                type="range"
                min={0}
                max={23}
                value={simHour}
                onChange={(e) => setSimHour(Number(e.target.value))}
                className="w-full accent-[#263C35]"
              />
              <div className="tabular mt-1 flex justify-between text-[11px] text-ink-muted">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>23:00</span>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-medium text-ink-soft">Seasonal pattern</p>
              <Segmented
                label="Seasonal pattern"
                value={simMonth}
                onChange={(m) => setSimMonth(m)}
                options={PATTERNS}
              />
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                The model only learned January and July 2025 behaviour, so every estimate uses one of these two patterns.
              </p>
            </div>

            <div>
              <label htmlFor="forecast-lag" className="mb-1.5 block text-xs font-medium text-ink-soft">
                Previous hour load <span className="font-normal text-ink-muted">(optional, sessions)</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="forecast-lag"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  placeholder="Auto — typical for this hour"
                  value={customLag1h}
                  onChange={(e) => setCustomLag1h(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229) runForecast();
                  }}
                  className="field w-full"
                />
                <button
                  type="button"
                  onClick={() => runForecast()}
                  disabled={simLoading}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-forest px-4 text-sm font-medium text-canvas shadow-soft transition-colors hover:bg-forest-soft disabled:opacity-60"
                >
                  <RotateCw className={cx("h-3.5 w-3.5", simLoading && "animate-spin")} aria-hidden="true" />
                  Update
                </button>
              </div>
            </div>
          </div>

          {/* Result */}
          <div className="flex flex-col p-6 lg:col-span-7 sm:p-8">
            {simError && !simResult ? (
              <DataUnavailable compact title="Forecast unavailable" message="Estimates are produced by the EVision prediction endpoint. Start the FastAPI service to run the forecaster." />
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="butter">Estimate</Badge>
                  <Badge tone="sage">{bestName}</Badge>
                  <Badge tone={isWeekend ? "peach" : "powder"}>{isWeekend ? "Weekend" : "Weekday"}</Badge>
                </div>

                <div className="mt-5" aria-live="polite">
                  <p className="text-sm text-ink-muted">
                    {selectedDay?.long}
                    {formattedDate ? `, ${formattedDate}` : ""} · {hourLabel(simHour)} · {simMonth === 7 ? "July" : "January"} pattern
                  </p>
                  <div className={cx("mt-1 flex items-baseline gap-3 transition-opacity", simLoading && "opacity-50")}>
                    <span className="tabular text-6xl font-semibold tracking-tight text-ink">
                      {p ? formatNumber(Math.round(p.predicted_sessions_primary)) : "—"}
                    </span>
                    <span className="text-base text-ink-soft">estimated sessions this hour</span>
                  </div>
                </div>

                <dl className="mt-6 grid grid-cols-1 divide-y divide-line rounded-md border border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                  <div className="px-4 py-3">
                    <dt className="text-[11px] text-ink-muted">Estimated energy</dt>
                    <dd className="tabular mt-0.5 text-lg font-semibold text-ink">
                      {p ? `${(p.estimated_energy_kwh / 1000).toFixed(1)} MWh` : "—"}
                    </dd>
                  </div>
                  <div className="px-4 py-3">
                    <dt className="text-[11px] text-ink-muted">Historical range (2025)</dt>
                    <dd className="tabular mt-0.5 text-lg font-semibold text-ink">
                      {p ? `${formatNumber(p.historical_min_sessions)}–${formatNumber(p.historical_max_sessions)}` : "—"}
                    </dd>
                  </div>
                  <div className="px-4 py-3">
                    <dt className="text-[11px] text-ink-muted">vs historical average</dt>
                    <dd className="tabular mt-0.5 text-lg font-semibold text-ink">
                      {vsHistorical !== null ? `${vsHistorical > 0 ? "+" : ""}${vsHistorical}%` : "—"}
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-ink-soft">24-hour estimated profile</p>
                  <Legend
                    items={[
                      { label: bestName, color: CHART.forest },
                      { label: "Linear regression", color: CHART.blue, dashed: true },
                      { label: "2025 historical avg", color: CHART.peach },
                    ]}
                  />
                </div>
                <div className="mt-3 h-64 flex-1">
                  {curve.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={curve} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <defs>
                          <linearGradient id="forecastFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={CHART.forest} stopOpacity={0.16} />
                            <stop offset="100%" stopColor={CHART.forest} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke={CHART.grid} vertical={false} />
                        <XAxis dataKey="hourLabel" {...axisProps} interval={3} />
                        <YAxis {...axisProps} />
                        <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} formatter={(v: number) => formatNumber(Math.round(v))} />
                        <ReferenceLine x={hourLabel(simHour)} stroke={CHART.forest} strokeOpacity={0.35} strokeDasharray="3 3" />
                        <Area type="monotone" dataKey="predicted_sessions_primary" name={`${bestName} (estimate)`} stroke={CHART.forest} strokeWidth={2.25} fill="url(#forecastFill)" animationDuration={ANIMATION_MS} />
                        <Line type="monotone" dataKey="predicted_sessions_lr" name="Linear regression (estimate)" stroke={CHART.blue} strokeWidth={1.5} strokeDasharray="4 4" dot={false} animationDuration={ANIMATION_MS} />
                        <Line type="monotone" dataKey="historical_avg_sessions" name="2025 historical avg" stroke={CHART.peach} strokeWidth={1.5} dot={false} animationDuration={ANIMATION_MS} />
                        {selectedPoint && (
                          <ReferenceDot x={selectedPoint.hourLabel} y={selectedPoint.predicted_sessions_primary} r={5} fill={CHART.forest} stroke="#fff" strokeWidth={2} />
                        )}
                      </ComposedChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartSkeleton height="h-64" />
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex items-start gap-2.5 border-t border-line bg-butter/40 px-6 py-3.5 text-xs leading-relaxed text-ink-soft sm:px-8">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-butter-deep" aria-hidden="true" />
          <p>
            These are model estimates, not guarantees. The model was trained on Beijing charging transactions from January and July 2025 only — it does not cover other months and does not describe charging behaviour in India.
          </p>
        </div>
      </section>

      <Disclosure
        title="Model Details"
        description="Accuracy metrics, model comparison, historical validation and feature importance"
        onToggle={setShowModelDetails}
      >
        {evalError ? (
          <DataUnavailable compact title="Model evaluation unavailable" message="Model metrics load from the EVision ML evaluation endpoint." />
        ) : (
          <div className="space-y-8">
            <div>
              <h3 className="text-sm font-semibold text-ink">Model comparison</h3>
              <p className="mt-1 text-xs text-ink-muted">Measured on held-out 2025 test hours. Higher R² and lower errors are better.</p>
              <div className="mt-4 overflow-x-auto rounded-md border border-line">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-canvas text-xs text-ink-muted">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 font-medium">Model</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">R²</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">RMSE</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">MAE</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">MAPE</th>
                    </tr>
                  </thead>
                  <tbody className="tabular divide-y divide-line">
                    {models.map((m) => (
                      <tr key={m.model_name} className={cx(m.is_best && "bg-sage/40")}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 font-medium text-ink">
                            {m.model_name}
                            {m.is_best && <Badge tone="forest">Selected</Badge>}
                          </div>
                          <p className="mt-0.5 text-xs text-ink-muted">{m.description}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-ink">{m.r2}</td>
                        <td className="px-4 py-3 text-right text-ink-soft">{m.rmse}</td>
                        <td className="px-4 py-3 text-right text-ink-soft">{m.mae}</td>
                        <td className="px-4 py-3 text-right text-ink-soft">{m.mape_pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {bestModel && (
                <p className="mt-2 text-xs text-ink-muted">
                  Trained on {formatNumber(bestModel.train_hours)} hours, tested on {formatNumber(bestModel.test_hours)} hours.
                </p>
              )}
            </div>

            {seasonal.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-ink">Accuracy by month</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {seasonal.map((s) => (
                    <div key={s.month_tag} className="rounded-md border border-line px-4 py-3">
                      <p className="text-sm font-medium text-ink">{s.segment}</p>
                      <dl className="tabular mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
                        <div>R² <span className="font-semibold text-ink">{s.r2}</span></div>
                        <div>RMSE <span className="font-semibold text-ink">{s.rmse}</span></div>
                        <div>MAE <span className="font-semibold text-ink">{s.mae}</span></div>
                        <div>MAPE <span className="font-semibold text-ink">{s.mape_pct}%</span></div>
                      </dl>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Panel
              className="shadow-none hover:shadow-none"
              title="Historical validation"
              description="Actual 2025 observations against out-of-sample predictions for held-out days 25–31. These are past results, not forecasts."
              actions={
                <Segmented
                  size="sm"
                  label="Validation month"
                  value={testMonth}
                  onChange={setTestMonth}
                  options={[
                    { value: "2025-07", label: "Jul 25–31" },
                    { value: "2025-01", label: "Jan 25–31" },
                  ]}
                />
              }
            >
              <Legend
                items={[
                  { label: "Actual (observed)", color: "#1F2422" },
                  { label: `${bestModel?.model_name ?? "Selected model"} prediction`, color: CHART.forest },
                ]}
              />
              <div className="mt-3 h-64">
                {chartSeries.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis dataKey="label" {...axisProps} interval={23} />
                      <YAxis {...axisProps} />
                      <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} />
                      <Line type="monotone" dataKey="actual_sessions" name="Actual (observed)" stroke="#1F2422" strokeWidth={1.5} dot={false} animationDuration={ANIMATION_MS} />
                      <Line type="monotone" dataKey="best_pred" name={`${bestModel?.model_name ?? "Selected model"} prediction`} stroke={CHART.forest} strokeOpacity={0.85} strokeWidth={1.75} dot={false} animationDuration={ANIMATION_MS} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartSkeleton height="h-64" />
                )}
              </div>
            </Panel>

            <Panel
              className="shadow-none hover:shadow-none"
              title="Feature importance"
              description="How much each input contributes to the tree-based models"
              actions={
                <Legend
                  items={[
                    { label: "Random Forest", color: CHART.forest },
                    { label: "GBT", color: CHART.blue },
                  ]}
                />
              }
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={features} layout="vertical" margin={{ left: 0, right: 12 }}>
                    <CartesianGrid stroke={CHART.grid} horizontal={false} />
                    <XAxis type="number" {...axisProps} unit="%" />
                    <YAxis type="category" dataKey="feature_label" {...axisProps} width={180} tick={{ fontSize: 11, fill: "#4A514D" }} />
                    <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: "#F4F2EC" }} />
                    <Bar dataKey="rf_importance_pct" name="Random Forest %" fill={CHART.forest} radius={[0, 2, 2, 0]} barSize={8} animationDuration={ANIMATION_MS} />
                    <Bar dataKey="gbt_importance_pct" name="GBT %" fill={CHART.blue} radius={[0, 2, 2, 0]} barSize={8} animationDuration={ANIMATION_MS} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <div className="rounded-md border border-line bg-canvas p-4">
              <h3 className="text-sm font-semibold text-ink">Data limitations</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-soft">
                <li>Training data: Beijing charging transactions from January and July 2025 only.</li>
                <li>Other months of 2025 are not represented; other dates use the closest learned pattern.</li>
                <li>Results describe Beijing behaviour and must not be read as Indian charging demand.</li>
                <li>Historical validation shows past accuracy; it does not guarantee future accuracy.</li>
              </ul>
            </div>
          </div>
        )}
      </Disclosure>
    </div>
  );
};
