import { useEffect, useState } from "react";
import { Bar, Card, PageHeader, Stat } from "@/components/ui";
import { api } from "@/services/api";
import type { StatsSummary } from "@/types";

export default function Statistics() {
  const [s, setS] = useState<StatsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () =>
      api
        .getStats()
        .then((x) => {
          setS(x);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    load();
    const t = window.setInterval(load, 4000);
    return () => window.clearInterval(t);
  }, []);

  if (loading) return <div className="text-neutral-500">Loading statistics…</div>;
  if (!s) return <div className="text-neutral-500">Statistics are unavailable.</div>;

  const maxCreature = Math.max(1, ...s.creatureBreakdown.map((c) => c.count));
  const maxWeapon = Math.max(1, ...s.weaponBreakdown.map((w) => w.count));
  const accuracy = s.accuracy === null ? "—" : `${Math.round(s.accuracy * 100)}%`;

  return (
    <>
      <PageHeader title="Statistics" subtitle="Every number here comes straight from your local kill log." art="tombstone" />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Today" value={s.today} />
        <Stat label="This week" value={s.thisWeek} />
        <Stat label="This month" value={s.thisMonth} />
        <Stat label="Lifetime" value={s.lifetime} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Creature breakdown">
          {s.creatureBreakdown.map((c) => (
            <Bar key={c.id} label={c.name} value={c.count} max={maxCreature} />
          ))}
        </Card>

        <Card title="Weapon breakdown">
          {s.weaponBreakdown.length === 0 ? (
            <p className="text-sm text-neutral-500">No kills recorded yet.</p>
          ) : (
            s.weaponBreakdown.map((w) => <Bar key={w.id} label={w.name} value={w.count} max={maxWeapon} />)
          )}
        </Card>

        <Card title="Records">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <Row label="Most killed" value={s.mostKilled ? `${s.mostKilled.name} (${s.mostKilled.count})` : "—"} />
            <Row label="Favourite weapon" value={s.favoriteWeapon ? s.favoriteWeapon.name : "—"} />
            <Row label="Most effective" value={s.mostEffectiveWeapon ? s.mostEffectiveWeapon.name : "—"} />
            <Row label="Longest streak" value={`${s.longestStreak}`} />
            <Row label="Best day" value={s.bestDay ? `${s.bestDay.count} (${s.bestDay.period})` : "—"} />
            <Row label="Best week" value={s.bestWeek ? `${s.bestWeek.count} (${s.bestWeek.period})` : "—"} />
          </dl>
        </Card>

        <Card title="Accuracy & encounters">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Accuracy" value={accuracy} sub={s.totalShots > 0 ? `${s.shotsOnTarget}/${s.totalShots} on target` : "No shots yet"} />
            <Stat label="Total encounters" value={s.totalEncounters} sub="Creatures that appeared" />
          </div>
        </Card>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-neutral-500">{label}</dt>
      <dd className="mt-0.5 text-neutral-100">{value}</dd>
    </div>
  );
}
