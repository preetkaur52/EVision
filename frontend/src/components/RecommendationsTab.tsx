import React, { useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import { Compass, Zap } from "lucide-react";
import { api } from "../api";
import { CHART, formatNumber } from "../chartTheme";
import type { IndiaRecommendation } from "../types";
import { Disclosure, LivePlaceholder, PageHeader, ScopeNote, Segmented, Skeleton, cx } from "./ui";

const HUB = "Fast-Charger Hub Expansion";

type Category = "ALL" | typeof HUB | "Coverage Gap Corridor";

function friendlyTrackLabel(rawType: string): string {
  return rawType === HUB ? "Cities needing more fast chargers" : "Areas with limited charging coverage";
}

function friendlyShortReason(r: IndiaRecommendation): string {
  if (r.recommendation_type === HUB) {
    return `${r.existing_stations} existing stations, but only ${r.fast_dc_share_pct}% are fast DC chargers.`;
  }
  return `Only ${r.existing_stations} station(s) and no fast chargers locally, next to ${r.neighbor_stations} nearby stations.`;
}

const HUB_COLOR = CHART.peach;
const GAP_COLOR = CHART.lavender;

const FALLBACK_METHOD =
  "Cities with at least 15 stations and under 40% fast-DC share are ranked by fast-charger deficit and city spread. Limited-coverage areas are 27 km spatial grid cells with 1–3 stations and no fast chargers, adjacent to corridors with 20+ nearby stations.";

function RecRow({ r }: { r: IndiaRecommendation }) {
  const isHub = r.recommendation_type === HUB;
  return (
    <li className="group grid grid-cols-[auto,1fr] gap-x-4 gap-y-3 px-5 py-4 transition-colors hover:bg-canvas sm:grid-cols-[auto,1fr,180px] sm:items-center">
      <span className="tabular flex h-8 w-8 items-center justify-center rounded-md bg-canvas text-xs font-semibold text-ink-soft ring-1 ring-line">
        {r.rank}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h3 className="truncate text-[15px] font-semibold text-ink">{r.location_name}</h3>
          <span className="text-sm text-ink-muted">{r.state}</span>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">{friendlyShortReason(r)}</p>
        <dl className="tabular mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
          <div>
            Existing <span className="font-semibold text-ink">{r.existing_stations}</span>
          </div>
          <div>
            Fast DC <span className="font-semibold text-ink">{r.fast_dc_stations}</span>
          </div>
          <div>
            Nearby <span className="font-semibold text-ink">{r.neighbor_stations}</span>
          </div>
        </dl>
      </div>
      <div className="col-span-2 sm:col-span-1">
        <div className="flex items-baseline justify-between text-xs">
          <span className="text-ink-muted">Priority</span>
          <span className="tabular font-semibold text-ink">
            {r.priority_score}
            <span className="font-normal text-ink-muted">/100</span>
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas ring-1 ring-line">
          <div
            className="h-full rounded-full transition-[width] duration-700"
            style={{
              width: `${Math.max(0, Math.min(100, r.priority_score))}%`,
              backgroundColor: isHub ? HUB_COLOR : GAP_COLOR,
            }}
          />
        </div>
      </div>
    </li>
  );
}

export const RecommendationsTab: React.FC = () => {
  const [recs, setRecs] = useState<IndiaRecommendation[]>([]);
  const [allStates, setAllStates] = useState<string[]>([]);
  const [methodology, setMethodology] = useState<Record<string, string>>({});
  const [category, setCategory] = useState<Category>("ALL");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getIndiaRecommendations("ALL", "ALL")
      .then((res) => {
        setAllStates(Array.from(new Set(res.recommendations.map((r) => r.state))).sort());
        setMethodology(res.methodology ?? {});
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getIndiaRecommendations("ALL", stateFilter)
      .then((res) => {
        if (!active) return;
        setRecs(res.recommendations);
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
  }, [stateFilter]);

  const hubs = useMemo(() => recs.filter((r) => r.recommendation_type === HUB), [recs]);
  const gaps = useMemo(() => recs.filter((r) => r.recommendation_type !== HUB), [recs]);
  const visible = category === "ALL" ? recs : category === HUB ? hubs : gaps;

  const methodEntries = Object.entries(methodology).filter(([, v]) => typeof v === "string" && v);

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Planning"
        title="Location recommendations"
        description="Where new charging infrastructure in India would make the biggest difference, ranked by a spatial priority score from the station dataset."
        actions={
          <>
            <label htmlFor="rec-state" className="sr-only">
              Filter by state
            </label>
            <select id="rec-state" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} className="field min-w-[180px]">
              <option value="ALL">All states & UTs</option>
              {allStates.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </>
        }
      />

      <>
          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-2">
            {[
              {
                key: HUB as Category,
                icon: Zap,
                title: "Cities needing more fast chargers",
                body: "Active charging cities where most chargers are still slow AC units.",
                count: hubs.length,
                tint: "bg-peach",
                iconColor: "text-peach-deep",
              },
              {
                key: "Coverage Gap Corridor" as Category,
                icon: Compass,
                title: "Areas with limited coverage",
                body: "Thinly served areas next to busy charging corridors, with no fast chargers yet.",
                count: gaps.length,
                tint: "bg-lavender",
                iconColor: "text-lavender-deep",
              },
            ].map((c) => {
              const Icon = c.icon;
              const active = category === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(active ? "ALL" : c.key)}
                  className={cx(
                    "flex items-start gap-4 bg-surface p-6 text-left transition-colors hover:bg-canvas",
                    active && "bg-canvas"
                  )}
                >
                  <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-md", c.tint)}>
                    <Icon className={cx("h-4 w-4", c.iconColor)} aria-hidden="true" />
                  </span>
                  <span className="flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] font-semibold text-ink">{c.title}</span>
                      <span className="tabular font-display text-3xl text-ink">{loading || error ? "—" : c.count}</span>
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-ink-muted">{c.body}</span>
                    <span className={cx("mt-3 inline-block text-xs font-medium", active ? "text-forest" : "text-ink-muted")}>
                      {active ? "Showing only this category" : "Show only this category"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
            <section className="overflow-hidden rounded-lg border border-line bg-surface shadow-soft xl:col-span-3">
              <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-[15px] font-semibold text-ink">Ranked locations</h2>
                  <p className="text-xs text-ink-muted">
                    {error ? (
                      "Awaiting live data"
                    ) : (
                      <>
                        {formatNumber(visible.length)} {visible.length === 1 ? "location" : "locations"}
                        {stateFilter !== "ALL" ? ` in ${stateFilter}` : " across India"}
                      </>
                    )}
                  </p>
                </div>
                <Segmented
                  size="sm"
                  label="Category"
                  value={category}
                  onChange={setCategory}
                  options={[
                    { value: "ALL" as Category, label: "All" },
                    { value: HUB as Category, label: "Fast chargers" },
                    { value: "Coverage Gap Corridor" as Category, label: "Coverage" },
                  ]}
                />
              </div>
              {loading ? (
                <div className="space-y-3 p-5">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : error ? (
                <div className="p-5">
                  <LivePlaceholder
                    className="h-[420px]"
                    title="Ranked locations"
                    message="Priority-ranked sites load from the India recommendations endpoint. Start the FastAPI service to populate this list."
                  />
                </div>
              ) : visible.length ? (
                <ol className="max-h-[560px] divide-y divide-line overflow-y-auto">
                  {visible.slice(0, 25).map((r) => (
                    <RecRow key={r.rank} r={r} />
                  ))}
                </ol>
              ) : (
                <p className="px-5 py-10 text-center text-sm text-ink-muted">No recommendations in this selection.</p>
              )}
            </section>

            <section className="overflow-hidden rounded-lg border border-line bg-surface shadow-soft xl:col-span-2">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 className="text-[15px] font-semibold text-ink">On the map</h2>
                <ul className="flex gap-4 text-xs text-ink-soft">
                  <li className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HUB_COLOR }} /> Fast chargers
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: GAP_COLOR }} /> Coverage
                  </li>
                </ul>
              </div>
              <div className="h-[480px] xl:h-[560px]">
                <MapContainer center={[22.5, 79.0]} zoom={4} scrollWheelZoom={true} style={{ height: "100%", width: "100%" }}>
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  {visible.map((r) => {
                    const isHub = r.recommendation_type === HUB;
                    return (
                      <CircleMarker
                        key={r.rank}
                        center={[r.lat, r.lng]}
                        radius={Math.max(6, Math.min(12, r.priority_score / 8))}
                        pathOptions={{ color: "#ffffff", fillColor: isHub ? HUB_COLOR : GAP_COLOR, fillOpacity: 0.9, weight: 2 }}
                      >
                        <Popup>
                          <div className="min-w-[210px] font-sans text-xs text-ink">
                            <div className="text-sm font-semibold">
                              #{r.rank} {r.location_name}, {r.state}
                            </div>
                            <div className="mt-0.5 text-ink-muted">
                              {friendlyTrackLabel(r.recommendation_type)} · Priority {r.priority_score}/100
                            </div>
                            <p className="mt-1.5 text-ink-soft">{friendlyShortReason(r)}</p>
                          </div>
                        </Popup>
                      </CircleMarker>
                    );
                  })}
                </MapContainer>
              </div>
            </section>
          </div>

          <Disclosure title="Scoring details" description={
              recs.length
                ? `Full ranked table of all ${recs.length} locations and how priority scores are calculated`
                : "Full ranked table and how priority scores are calculated"
            }>
            <div className="space-y-5">
              <div className="rounded-md border border-line bg-canvas p-4 text-sm leading-relaxed text-ink-soft">
                <p className="font-semibold text-ink">How priority scores (0–100) are calculated</p>
                {methodEntries.length ? (
                  <dl className="mt-2 space-y-1.5">
                    {methodEntries.map(([k, v]) => (
                      <div key={k}>
                        <dt className="inline font-medium capitalize text-ink">{k.replace(/_/g, " ")}: </dt>
                        <dd className="inline">{v}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="mt-1">{FALLBACK_METHOD}</p>
                )}
              </div>
              <div className="max-h-[440px] overflow-auto rounded-md border border-line">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="sticky top-0 bg-canvas text-xs text-ink-muted">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 font-medium">Rank</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Location</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Category</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Score</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Existing</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Fast DC</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Rationale</th>
                    </tr>
                  </thead>
                  <tbody className="tabular divide-y divide-line text-ink-soft">
                    {recs.map((r) => (
                      <tr key={r.rank} className="hover:bg-canvas">
                        <td className="px-4 py-2.5 text-ink-muted">#{r.rank}</td>
                        <td className="px-4 py-2.5">
                          <span className="font-medium text-ink">{r.location_name}</span>
                          <span className="block text-xs text-ink-muted">{r.state}</span>
                        </td>
                        <td className="px-4 py-2.5 text-xs">{friendlyTrackLabel(r.recommendation_type)}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-ink">{r.priority_score}</td>
                        <td className="px-4 py-2.5 text-right">{r.existing_stations}</td>
                        <td className="px-4 py-2.5 text-right">
                          {r.fast_dc_stations} ({r.fast_dc_share_pct}%)
                        </td>
                        <td className="px-4 py-2.5 text-xs">{r.rationale}</td>
                      </tr>
                    ))}
                    {!recs.length && (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-sm text-ink-muted">
                          {error ? "Preview: ranked rows appear when the EVision API is running." : "Loading locations…"}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </Disclosure>

          <ScopeNote>
            Recommendations use Indian station coverage only. They do not use Beijing demand data or the forecasting model.
          </ScopeNote>
      </>
    </div>
  );
};
