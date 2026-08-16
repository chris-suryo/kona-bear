import type { DashboardData } from "@/lib/types";
import { batteryPct } from "@/lib/score";

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div className="muted" style={{ marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{value}</div>
      {sub && <div className="muted">{sub}</div>}
    </div>
  );
}

function timeAgo(ts: string): string {
  const mins = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}

export default function VitalsRow({ data }: { data: DashboardData }) {
  const hb = data.latest_heartbeat;
  const pct = batteryPct(hb?.battery_mv ?? null);
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <Tile
        label="Battery"
        value={pct == null ? "—" : `${pct}%`}
        sub={hb?.battery_mv ? `${(hb.battery_mv / 1000).toFixed(2)}V` : undefined}
      />
      <Tile
        label="Last heartbeat"
        value={hb ? timeAgo(hb.ts) : "—"}
        sub={hb?.fw_version ?? undefined}
      />
      <Tile
        label="WiFi"
        value={hb ? (hb.wifi_home ? "Home" : "Away") : "—"}
        sub={hb?.rssi != null ? `${hb.rssi} dBm` : undefined}
      />
    </div>
  );
}
