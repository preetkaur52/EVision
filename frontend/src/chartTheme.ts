export const CHART = {
  forest: "#263C35",
  blue: "#4F74A6",
  peach: "#B9764A",
  lavender: "#7D6AAE",
  sage: "#5E8A6C",
  butter: "#A68A2E",
  muted: "#B7B9B4",
  grid: "#ECEAE4",
  axis: "#7A807C",
};

export const SERIES = [
  CHART.forest,
  CHART.blue,
  CHART.peach,
  CHART.lavender,
  CHART.sage,
  CHART.butter,
];

export const tooltipStyle = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #E8E6E0",
  borderRadius: "8px",
  color: "#1F2422",
  fontSize: "12px",
  padding: "8px 12px",
  boxShadow: "0 12px 32px rgba(31, 36, 34, 0.10)",
};

export const tooltipLabelStyle = {
  color: "#7A807C",
  fontSize: "11px",
  marginBottom: "4px",
};

export const axisProps = {
  stroke: CHART.axis,
  tick: { fontSize: 11, fill: CHART.axis },
  tickLine: false,
  axisLine: false,
} as const;

export const ANIMATION_MS = 700;

export const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

export function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}

export function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}
