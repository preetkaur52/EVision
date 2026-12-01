import React from "react";
import { PageHeader } from "./ui";

const SECTIONS = [
  {
    title: "Data sources",
    tone: "bg-powder",
    items: [
      "Beijing EV charging transactions, January and July 2025 — used to learn hourly demand.",
      "Beijing station catalogue — site type, power capacity and charger counts.",
      "Indian public charging station dataset — locations, operators and power ratings.",
    ],
  },
  {
    title: "Processing",
    tone: "bg-sage",
    items: [
      "Raw records are cleaned and de-duplicated with Apache Spark (Scala and Spark SQL).",
      "Sessions are aggregated by hour, day and station to build demand features.",
      "Indian stations are placed on a spatial grid to measure coverage and neighbours.",
    ],
  },
  {
    title: "Modelling",
    tone: "bg-lavender",
    items: [
      "Linear Regression, Random Forest and Gradient-Boosted Trees are trained with Spark MLlib.",
      "The best model is chosen on held-out test hours (days 25–31 of each month).",
      "Location priority scores combine fast-charger deficit, station spread and nearby demand corridors.",
    ],
  },
  {
    title: "Limitations",
    tone: "bg-peach",
    items: [
      "Demand predictions are estimates based only on January and July 2025 Beijing data.",
      "Beijing demand does not describe Indian charging behaviour; the datasets are kept separate.",
      "Recommendations reflect station coverage, not observed Indian demand.",
    ],
  },
];

export const AboutTab: React.FC = () => (
  <div className="space-y-10">
    <PageHeader
      eyebrow="About"
      title="How EVision works"
      description="EVision is a big-data pipeline and dashboard for EV charging demand forecasting and charging location intelligence. Results are served by a FastAPI backend."
    />
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-2">
      {SECTIONS.map((s) => (
        <section key={s.title} className="bg-surface p-6">
          <div className="flex items-center gap-2.5">
            <span className={`h-2.5 w-2.5 rounded-sm ${s.tone}`} aria-hidden="true" />
            <h2 className="text-[15px] font-semibold text-ink">{s.title}</h2>
          </div>
          <ul className="mt-4 space-y-2.5">
            {s.items.map((it) => (
              <li key={it} className="flex gap-3 text-sm leading-relaxed text-ink-soft">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-muted" aria-hidden="true" />
                {it}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
    <p className="text-sm text-ink-muted">
      Stack: Apache Spark · Scala · Spark SQL · Spark MLlib · FastAPI · React · Recharts · Leaflet.
    </p>
  </div>
);
