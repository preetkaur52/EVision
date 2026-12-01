import React, { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight } from "lucide-react";
import { api } from "../api";
import {
  ANIMATION_MS,
  CHART,
  axisProps,
  formatCompact,
  formatNumber,
  hourLabel,
  tooltipLabelStyle,
  tooltipStyle,
} from "../chartTheme";
import type {
  DailyDemandPoint,
  EquipmentItem,
  HourlyDemandPoint,
  IndiaOverview,
  OverviewSummary,
  WeekdayWeekendPoint,
} from "../types";
import type { ViewId } from "./Sidebar";
import {
  ChartSkeleton,
  DataUnavailable,
  LivePlaceholder,
  placeholderStats,
  Legend,
  PageHeader,
  Panel,
  ScopeNote,
  Segmented,
  Skeleton,
  StatStrip,
} from "./ui";

const EQUIP_COLORS = [CHART.forest, CHART.blue, CHART.muted];

type MonthFilter = "ALL" | "2025-01" | "2025-07";

const MONTH_OPTIONS = [
  { value: "ALL" as MonthFilter, label: "Both months" },
  { value: "2025-01" as MonthFilter, label: "January" },
  { value: "2025-07" as MonthFilter, label: "July" },
] as const;

export const OverviewTab: React.FC<{ onNavigate: (id: ViewId) => void }> = ({ onNavigate }) => {
  const [month, setMonth] = useState<MonthFilter>("ALL");
  const [summary, setSummary] = useState<OverviewSummary | null>(null);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [india, setIndia] = useState<IndiaOverview | null>(null);
  const [hourly, setHourly] = useState<HourlyDemandPoint[]>([]);
  const [weekdayWeekend, setWeekdayWeekend] = useState<WeekdayWeekendPoint[]>([]);
  const [daily, setDaily] = useState<DailyDemandPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getBeijingOverview()
      .then((ov) => {
        if (!active) return;
        setSummary(ov.summary);
        setEquipment(ov.equipment_breakdown);
      })
      .catch((err) => active && setError(err.message));
    api
      .getIndiaOverview()
      .then((res) => active && setIndia(res.overview))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([api.getBeijingHourly(month), api.getBeijingDaily(month)])
      .then(([hRes, dRes]) => {
        if (!active) return;
        setHourly(hRes.hourly);
        setWeekdayWeekend(hRes.weekday_weekend);
        setDaily(dRes.daily);
        setLoading(false);
      })
      .catch((err) => {
        if (active) {
          setError(err.message);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [month]);

  const wwMerged = useMemo(
    () =>
      Array.from({ length: 24 }, (_, h) => {
        const wd = weekdayWeekend.find((r) => r.day_type === "Weekday" && r.hour === h);
        const we = weekdayWeekend.find((r) => r.day_type === "Weekend" && r.hour === h);
        return {
          hourLabel: hourLabel(h),
          weekdayAvg: wd?.avg_sessions_per_day_hour ?? 0,
          weekendAvg: we?.avg_sessions_per_day_hour ?? 0,
        };
      }),
    [weekdayWeekend]
  );

  const hourlyFormatted = useMemo(
    () => hourly.map((h) => ({ ...h, hourLabel: hourLabel(h.hour) })),
    [hourly]
  );

  const avgDailySessions = useMemo(() => {
    if (!daily.length) return null;
    return Math.round(daily.reduce((s, d) => s + d.session_count, 0) / daily.length);
  }, [daily]);

  const peakHourInView = useMemo(() => {
    if (!hourly.length) return null;
    return hourly.reduce((a, b) =>
      b.avg_daily_sessions_in_hour > a.avg_daily_sessions_in_hour ? b : a
    );
  }, [hourly]);

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="EVision · Overview"
        title={
          <>
            Know when drivers charge, <em className="text-forest">and where India needs chargers next.</em>
          </>
        }
        description="EVision learns hourly charging demand from real charging transactions, maps India's public charging network, and highlights the places where new chargers would help most."
      />

      <section aria-labelledby="how-heading" className="grid gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-3">
        <h2 id="how-heading" className="sr-only">
          How EVision works
        </h2>
        {[
          {
            step: "01",
            title: "Learn demand",
            body: "Spark MLlib models learn hourly charging patterns from Beijing transactions (January and July 2025).",
            tone: "bg-powder",
            target: "prediction" as ViewId,
            cta: "Open forecaster",
          },
          {
            step: "02",
            title: "Map coverage",
            body: "A cleaned dataset of Indian public charging stations shows where infrastructure exists today.",
            tone: "bg-sage",
            target: "india-map" as ViewId,
            cta: "Explore the map",
          },
          {
            step: "03",
            title: "Recommend sites",
            body: "Spatial scoring flags cities short on fast chargers and areas with thin coverage.",
            tone: "bg-peach",
            target: "recommendations" as ViewId,
            cta: "See recommendations",
          },
        ].map((s) => (
          <button
            key={s.step}
            type="button"
            onClick={() => onNavigate(s.target)}
            className="group flex flex-col items-start bg-surface p-6 text-left transition-colors hover:bg-canvas"
          >
            <span className={`rounded px-1.5 py-0.5 font-mono text-[11px] text-ink-soft ${s.tone}`}>
              {s.step}
            </span>
            <span className="mt-4 text-base font-semibold text-ink">{s.title}</span>
            <span className="mt-1.5 text-sm leading-relaxed text-ink-muted">{s.body}</span>
            <span className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-forest">
              {s.cta}
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </span>
          </button>
        ))}
      </section>

      <>
          <section aria-labelledby="demand-heading" className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="demand-heading" className="font-display text-3xl text-ink">
                  Charging demand
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Beijing charging transactions · January and July 2025
                </p>
              </div>
              <Segmented label="Month" value={month} onChange={setMonth} options={MONTH_OPTIONS} />
            </div>

            {summary ? (
              <StatStrip
                items={[
                  {
                    label: "Charging sessions",
                    value: formatCompact(summary.cleaned_transactions),
                    hint: `Verified from ${formatCompact(summary.raw_transactions)} raw records`,
                    tone: "powder",
                  },
                  {
                    label: "Energy delivered",
                    value: `${(summary.total_elec_kwh / 1_000_000).toFixed(1)} GWh`,
                    hint: `${summary.avg_kwh_per_session} kWh per session on average`,
                    tone: "butter",
                  },
                  {
                    label: "Average daily demand",
                    value: avgDailySessions !== null ? formatNumber(avgDailySessions) : "—",
                    hint: "Sessions per day in the selected period",
                    tone: "sage",
                  },
                  {
                    label: "Peak hour",
                    value: hourLabel(summary.peak_hour),
                    hint: `${formatCompact(summary.peak_hour_sessions)} sessions started at peak`,
                    tone: "lavender",
                  },
                ]}
              />
            ) : error ? (
              <StatStrip
                items={placeholderStats([
                  { label: "Charging sessions", tone: "powder" },
                  { label: "Energy delivered", tone: "butter" },
                  { label: "Average daily demand", tone: "sage" },
                  { label: "Peak hour", tone: "lavender" },
                ])}
              />
            ) : (
              <Skeleton className="h-[118px] w-full" />
            )}

            <Panel
              title="When drivers charge"
              description={
                peakHourInView
                  ? `Average sessions started in each hour. Demand peaks around ${hourLabel(peakHourInView.hour)} in this period.`
                  : "Average sessions started in each hour of the day."
              }
            >
              {error && !hourly.length ? (
                <LivePlaceholder className="h-80" title="Hourly demand chart" message="Hourly session counts load from the Beijing demand endpoint." />
              ) : loading && !hourly.length ? (
                <ChartSkeleton height="h-80" />
              ) : (
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={hourlyFormatted} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="hourlyFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={CHART.forest} stopOpacity={0.18} />
                          <stop offset="100%" stopColor={CHART.forest} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis dataKey="hourLabel" {...axisProps} interval={2} />
                      <YAxis {...axisProps} />
                      <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ stroke: CHART.muted }} />
                      <Area
                        type="monotone"
                        dataKey="avg_daily_sessions_in_hour"
                        name="Avg sessions / hour"
                        stroke={CHART.forest}
                        fill="url(#hourlyFill)"
                        strokeWidth={2}
                        animationDuration={ANIMATION_MS}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Panel
                title="Weekdays vs weekends"
                description="Commuter charging shapes weekday demand; weekends spread more evenly."
                actions={
                  <Legend
                    items={[
                      { label: "Weekday", color: CHART.forest },
                      { label: "Weekend", color: CHART.peach },
                    ]}
                  />
                }
              >
                {!weekdayWeekend.length ? (
                  error ? (
                    <LivePlaceholder className="h-64" title="Weekday vs weekend chart" />
                  ) : (
                    <ChartSkeleton height="h-64" />
                  )
                ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={wwMerged} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis dataKey="hourLabel" {...axisProps} interval={3} />
                      <YAxis {...axisProps} />
                      <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} />
                      <Line type="monotone" dataKey="weekdayAvg" name="Weekday avg" stroke={CHART.forest} strokeWidth={2} dot={false} animationDuration={ANIMATION_MS} />
                      <Line type="monotone" dataKey="weekendAvg" name="Weekend avg" stroke={CHART.peach} strokeWidth={2} dot={false} animationDuration={ANIMATION_MS} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                )}
              </Panel>

              <Panel
                title="Daily charging volume"
                description="Sessions per day. Summer demand runs well above winter."
                actions={
                  <Legend
                    items={[
                      { label: "January", color: CHART.blue },
                      { label: "July", color: CHART.forest },
                    ]}
                  />
                }
              >
                {!daily.length ? (
                  error ? (
                    <LivePlaceholder className="h-64" title="Daily volume chart" />
                  ) : (
                    <ChartSkeleton height="h-64" />
                  )
                ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={daily} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis dataKey="date" {...axisProps} tickFormatter={(d: string) => d.slice(5)} minTickGap={16} />
                      <YAxis {...axisProps} />
                      <Tooltip formatter={(v: number) => formatNumber(v)} contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: "#F4F2EC" }} />
                      <Bar dataKey="session_count" name="Daily sessions" radius={[2, 2, 0, 0]} animationDuration={ANIMATION_MS}>
                        {daily.map((entry, idx) => (
                          <Cell key={idx} fill={entry.month_tag === "2025-07" ? CHART.forest : CHART.blue} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                )}
              </Panel>
            </div>
          </section>

          <section aria-labelledby="infra-heading" className="space-y-5">
            <div>
              <h2 id="infra-heading" className="font-display text-3xl text-ink">
                Charging infrastructure
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                How charging is supplied — by charger type in the demand data, and by station count in India.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
              <Panel
                className="lg:col-span-3"
                title="Charger types used"
                description="Share of Beijing sessions by charger type"
              >
                {equipment.length ? (
                  <div className="flex flex-col items-center gap-6 sm:flex-row">
                    <div className="h-44 w-44 shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={equipment} dataKey="session_count" nameKey="equipment_type" innerRadius={52} outerRadius={78} paddingAngle={1.5} stroke="none" animationDuration={ANIMATION_MS}>
                            {equipment.map((_, i) => (
                              <Cell key={i} fill={EQUIP_COLORS[i % EQUIP_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(v: number) => formatNumber(v)} contentStyle={tooltipStyle} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="w-full divide-y divide-line">
                      {equipment.map((eq, i) => (
                        <li key={eq.equipment_type} className="flex items-center justify-between py-3 text-sm">
                          <span className="flex items-center gap-2.5 font-medium text-ink">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: EQUIP_COLORS[i % EQUIP_COLORS.length] }} />
                            {eq.equipment_type}
                          </span>
                          <span className="tabular text-ink-muted">
                            <span className="font-semibold text-ink">{eq.share_pct}%</span>
                            <span className="mx-2 text-line-strong">/</span>
                            {eq.avg_kwh_per_session} kWh avg
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : error ? (
                  <LivePlaceholder className="h-44" title="Charger type breakdown" />
                ) : (
                  <Skeleton className="h-44 w-full" />
                )}
                {summary && (
                  <p className="mt-4 text-sm text-ink-muted">
                    {formatNumber(summary.active_stations)} of {formatNumber(summary.total_stations_catalog)} catalogued stations recorded sessions; average stay {summary.avg_duration_min} minutes.
                  </p>
                )}
              </Panel>

              <Panel
                className="lg:col-span-2"
                title="India's public network"
                description="From the Indian station dataset"
              >
                {india ? (
                  <dl className="divide-y divide-line">
                    {[
                      ["Charging stations", formatNumber(india.unique_stations)],
                      ["States & UTs covered", formatNumber(india.states_covered)],
                      ["Cities & towns", formatNumber(india.cities_covered)],
                      ["Fast chargers (22 kW+)", formatNumber(india.fast_dc_stations)],
                    ].map(([k, v]) => (
                      <div key={k} className="flex items-baseline justify-between py-3">
                        <dt className="text-sm text-ink-muted">{k}</dt>
                        <dd className="tabular text-lg font-semibold text-ink">{v}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <DataUnavailable compact title="India data unavailable" message="Station counts load from the India overview endpoint." />
                )}
                <button
                  type="button"
                  onClick={() => onNavigate("india-map")}
                  className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-forest hover:underline"
                >
                  Open India map <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </Panel>
            </div>

            <ScopeNote>
              Demand figures describe Beijing charging behaviour and are not a measure of Indian demand. India figures describe station coverage only.
            </ScopeNote>
          </section>
      </>
    </div>
  );
};
