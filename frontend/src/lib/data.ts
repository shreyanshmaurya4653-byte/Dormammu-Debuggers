export type Cabin = "ECONOMY" | "PREMIUM_ECONOMY" | "BUSINESS" | "FIRST";
export type InsightLabel = "LOW" | "TYPICAL" | "HIGH";

export const MIN_DATE = "2026-12-04";
export const MAX_DATE = "2027-01-02";

export interface AirlineVisual {
  code: string;
  name: string;
  color: string;
}

export const AIRLINE_VISUALS: AirlineVisual[] = [
  { code: "SC", name: "SkyConnect Airways", color: "#0d9488" },
  { code: "AV", name: "AeroVista Airlines", color: "#6366f1" },
  { code: "CJ", name: "CloudJet", color: "#d97706" },
  { code: "BH", name: "BlueHorizon Airways", color: "#0284c7" },
  { code: "SW", name: "SwiftWings", color: "#e11d48" },
];

export const AIRLINE_MAP = new Map(AIRLINE_VISUALS.map((a) => [a.code, a]));

export const DATASET_STATS = {
  airports: 10,
  routes: 14,
  airlines: 5,
  days: 30,
  flights: 1260,
};

export function timeBucket(isoOrMs: string | number): "EARLY" | "MORNING" | "AFTERNOON" | "EVENING" {
  const h = new Date(isoOrMs).getHours();
  if (h < 6) return "EARLY";
  if (h < 12) return "MORNING";
  if (h < 18) return "AFTERNOON";
  return "EVENING";
}
