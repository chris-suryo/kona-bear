export type ActivityClass = "rest" | "light" | "active";

export interface MinuteRow {
  ts: string;
  var_mag: number;
  class: ActivityClass;
  battery_mv: number | null;
}

export interface TrendDay {
  day: string;
  active_min: number;
  light_min: number;
  rest_min: number;
}

export interface Heartbeat {
  ts: string;
  rssi: number | null;
  battery_mv: number | null;
  fw_version: string | null;
  wifi_home: boolean;
}

export interface LocationRow {
  ts: string;
  lat: number;
  lon: number;
  hdop: number | null;
  source: "gnss" | "wifi" | "sim";
}

export interface AlertRow {
  ts: string;
  kind: "escape" | "deadman" | "low_battery" | "recovered";
  message: string | null;
  acked_at: string | null;
}

export interface DashboardData {
  tz: string;
  generated_at: string;
  today: MinuteRow[];
  trend: TrendDay[];
  baseline_weighted: number;
  latest_heartbeat: Heartbeat | null;
  battery_series: { ts: string; battery_mv: number }[];
  last_location: LocationRow | null;
  breadcrumbs: LocationRow[];
  alerts: AlertRow[];
}
