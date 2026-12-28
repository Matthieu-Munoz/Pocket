// The features _Découvrir Pocket_ lists, by key (`features.ts` has their words).
export const FEATURE_KEYS = [
  "lines",
  "month",
  "subscriptions",
  "yearly",
  "project",
  "expense",
  "test",
  "tags",
  "search",
  "day",
  "upcoming",
  "reports",
  "checkIn",
  "close",
  "words",
  "devices",
  "export",
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
