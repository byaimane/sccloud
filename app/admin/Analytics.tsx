import { useState } from "react"
import { ArrowUpRight, Users, CreditCard, Sparkles, DollarSign } from "lucide-react"
import { Snapshot, money, isoDay } from "@/lib/console"
const date = (v: string) =>
  new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric" })
const day = (v: string) => new Date(v).toISOString().slice(0, 10)
export const inRange = (time: string, range: number) => day(time) >= day(isoDay(range - 1))
function line(items: number[], width: number, height: number, max: number) {
  const points = items.map((v, i) => [(width * i) / (items.length - 1), height * (1 - v / max)])
  return points
    .map(([x, y], i) => {
      if (!i) return "M0 " + y
      const [ox, oy] = points[i - 1],
        mid = (x + ox) / 2
      return "C" + mid + " " + oy + " " + mid + " " + y + " " + x + " " + y
    })
    .join(" ")
}
export function Analytics({
  data,
  range,
  go,
}: {
  data: Snapshot
  range: number
  go: (v: string) => void
}) {
  const [hover, focus] = useState<number>()
  const { payments, users, plans } = data
  const paid = payments.filter((v) => v.status === "Paid" && inRange(v.at, range))
  const revenue = paid.reduce((n, v) => n + v.amount, 0)
  const days = Array.from({ length: range }, (_, i) => isoDay(range - 1 - i))
  const totals = days.map((d) =>
    paid.filter((p) => day(p.at) === day(d)).reduce((n, p) => n + p.amount, 0),
  )
  const max = Math.max(400, Math.ceil(Math.max(...totals) / 400) * 400)
  const ticks = range === 7 ? 7 : 6
  const colors = ["#345ff1", "#8b6af6", "#18b89a", "#ed9e32"]
  const distribution = plans.map((p) => users.filter((u) => u.plan === p.id).length)
  const customers = users.filter((u) => u.plan !== "free" && !u.trial && !u.suspended)
  const stats = [
    {
      name: "Revenue",
      value: money(revenue),
      icon: DollarSign,
      to: "Transactions",
      desc: paid.length + " payments",
      color: "#315df2",
    },
    {
      name: "Total users",
      value: users.length,
      icon: Users,
      to: "Users",
      desc: "+" + users.filter((u) => inRange(u.joined, range)).length + " in " + range + " days",
      color: "#8551df",
    },
    {
      name: "Paid users",
      value: customers.length,
      icon: CreditCard,
      to: "Users",
      desc: users.length
        ? Math.round((customers.length * 100) / users.length) + "% of all users"
        : "No users yet",
      color: "#069e80",
    },
    {
      name: "AI credits used",
      value: users.reduce((n, v) => n + v.used, 0),
      icon: Sparkles,
      to: "Plans",
      desc: "All time",
      color: "#dd8025",
    },
  ]
  return (
    <>
      <div className="metricRow">
        {stats.map(({ name, icon: Icon, desc, value, color, to }) => (
          <button key={name} onClick={() => go(to)} className="adcard metric">
            <div className="row">
              <i style={{ color, background: color + "11" }}>
                <Icon />
              </i>
              {name}
              <ArrowUpRight />
            </div>
            <strong>{value.toLocaleString()}</strong>
            <small>{desc}</small>
          </button>
        ))}
      </div>
      <div className="chartRow">
        <section className="adcard revenuePanel">
          <div className="between">
            <h2>Revenue</h2>
            <small>
              <i style={{ background: colors[0] }} />
              Paid · USD
            </small>
          </div>
          <div
            className="graph"
            onMouseLeave={() => focus(undefined)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              focus(
                Math.max(
                  0,
                  Math.min(
                    range - 1,
                    Math.round(((e.clientX - rect.left) / rect.width) * (range - 1)),
                  ),
                ),
              )
            }}
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="rule" style={{ top: i * 25 + "%" }}>
                <span>${((max / 100) * (4 - i)) / 4}</span>
              </div>
            ))}
            <svg
              viewBox="0 0 600 180"
              preserveAspectRatio="none"
              role="img"
              aria-label={"Daily revenue for the last " + range + " days. Total " + money(revenue)}
            >
              <defs>
                <linearGradient id="fillColor" x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="#3465fa" stopOpacity=".26" />
                  <stop offset="100%" stopColor="#3465fa" stopOpacity=".015" />
                </linearGradient>
              </defs>
              <path d={line(totals, 600, 180, max) + " L600 180 H0 Z"} fill="url(#fillColor)" />
              <path
                d={line(totals, 600, 180, max)}
                fill="none"
                stroke="#3564f6"
                strokeWidth="2.6"
                vectorEffect="non-scaling-stroke"
                strokeLinecap="round"
              />
            </svg>
            {Array.from({ length: ticks }, (_, i) => (
              <span key={i} style={{ left: (100 * i) / (ticks - 1) + "%" }}>
                {date(days[Math.round((i * (range - 1)) / (ticks - 1))])}
              </span>
            ))}
            {hover !== undefined && hover < range && (
              <div
                className="point"
                style={{
                  left: (hover * 100) / (range - 1) + "%",
                  bottom: (totals[hover] * 100) / max + "%",
                }}
              >
                <b style={hover > range * 0.65 ? { right: 0 } : { left: 0 }}>
                  {date(days[hover])} · {money(totals[hover])}
                </b>
              </div>
            )}
          </div>
        </section>
        <section className="adcard donutPanel">
          <div className="between">
            <h2>Users by plan</h2>
            <button className="link" onClick={() => go("Plans")}>
              Edit plans
            </button>
          </div>
          <div className="donut">
            <svg viewBox="0 0 140 140">
              <circle cx="70" cy="70" r="58" stroke="#eff2f8" strokeWidth="17" fill="none" />
              {distribution.map((n, i) => (
                <circle
                  key={i}
                  cx="70"
                  cy="70"
                  r="58"
                  stroke={colors[i]}
                  fill="none"
                  strokeWidth="17"
                  pathLength="100"
                  strokeDasharray={Math.max(0, (n * 100) / (users.length || 1) - 0.65) + " 100"}
                  strokeDashoffset={
                    (-100 * distribution.slice(0, i).reduce((a, b) => a + b, 0)) /
                    (users.length || 1)
                  }
                />
              ))}
            </svg>
            <strong>{users.length}</strong>
            <small>Users</small>
          </div>
          <div className="legend">
            {plans.map((p, i) => (
              <div key={p.id}>
                <i style={{ background: colors[i] }} />
                {p.name}
                <b>{distribution[i]}</b>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}
