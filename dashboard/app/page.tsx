import AlertBanner from "@/components/AlertBanner";
import LocationMap from "@/components/LocationMap";
import ScoreRing from "@/components/ScoreRing";
import TodayStrip from "@/components/TodayStrip";
import TrendBars from "@/components/TrendBars";
import VitalsRow from "@/components/VitalsRow";
import { getDashboardData } from "@/lib/data";
import { computeScore } from "@/lib/score";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { data, source } = await getDashboardData();
  const score = computeScore(data);
  const away = data.latest_heartbeat ? !data.latest_heartbeat.wifi_home : false;

  return (
    <main>
      <header style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <h1 style={{ margin: "6px 0 0", fontSize: 24 }}>Kona 🐕</h1>
        <span
          className="muted"
          style={away ? { color: "var(--status-critical)", fontWeight: 700 } : undefined}
        >
          {away ? "⚠ away from home" : "home"}
        </span>
      </header>

      <AlertBanner alerts={data.alerts} tz={data.tz} />

      <section className="card">
        <ScoreRing score={score} />
      </section>

      <section className="card">
        <h2>Today</h2>
        <TodayStrip minutes={data.today} tz={data.tz} />
      </section>

      <section className="card">
        <h2>Active minutes — last 14 days</h2>
        <TrendBars trend={data.trend} />
      </section>

      <section className="card">
        <h2>Device</h2>
        <VitalsRow data={data} />
      </section>

      {data.last_location && (
        <section className="card">
          <h2>Location</h2>
          <LocationMap last={data.last_location} breadcrumbs={data.breadcrumbs} />
          <div className="muted" style={{ marginTop: 8 }}>
            Last fix{" "}
            {new Date(data.last_location.ts).toLocaleString("en-US", {
              timeZone: data.tz,
              month: "numeric", day: "numeric",
              hour: "numeric", minute: "2-digit",
            })}{" "}
            via {data.last_location.source}
            {data.last_location.hdop != null && ` · hdop ${data.last_location.hdop}`}
          </div>
        </section>
      )}

      <footer className="muted" style={{ textAlign: "center" }}>
        {source === "fixture" ? "fixture data (no backend configured)" : "synthetic data — no device exists yet"}
        {" · "}updated{" "}
        {new Date(data.generated_at).toLocaleTimeString("en-US", {
          timeZone: data.tz, hour: "numeric", minute: "2-digit",
        })}
      </footer>
    </main>
  );
}
