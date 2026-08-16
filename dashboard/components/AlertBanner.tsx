import type { AlertRow } from "@/lib/types";

// Status colors are reserved for state and always paired with an icon +
// label — never color alone, never reused as series colors.
const STYLE: Record<AlertRow["kind"], { color: string; icon: string; label: string }> = {
  escape: { color: "var(--status-critical)", icon: "⚠", label: "Escape" },
  deadman: { color: "var(--status-serious)", icon: "⏱", label: "Gone quiet" },
  low_battery: { color: "var(--status-warning)", icon: "🔋", label: "Low battery" },
  recovered: { color: "var(--status-good)", icon: "✓", label: "Recovered" },
};

// Show a banner only for a recent, unresolved situation: the newest alert,
// if it's under 24h old and not a recovery.
export default function AlertBanner({ alerts, tz }: { alerts: AlertRow[]; tz: string }) {
  const latest = alerts[0];
  if (!latest) return null;
  const ageMs = Date.now() - new Date(latest.ts).getTime();
  if (latest.kind === "recovered" || ageMs > 24 * 3600 * 1000) return null;

  const s = STYLE[latest.kind];
  return (
    <div
      role="alert"
      className="card"
      style={{ borderLeft: `4px solid ${s.color}`, display: "flex", gap: 10, alignItems: "center" }}
    >
      <span aria-hidden style={{ fontSize: 20 }}>{s.icon}</span>
      <div>
        <div style={{ fontWeight: 700 }}>{s.label}</div>
        <div className="muted">
          {latest.message} ·{" "}
          {new Date(latest.ts).toLocaleString("en-US", {
            timeZone: tz,
            month: "numeric", day: "numeric",
            hour: "numeric", minute: "2-digit",
          })}
        </div>
      </div>
    </div>
  );
}
