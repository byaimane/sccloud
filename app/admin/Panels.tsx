import { useState } from "react"
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Landmark,
  Pencil,
  Search,
  Plus,
  X,
  WalletCards,
  ShieldCheck,
} from "lucide-react"
import {
  Gateway,
  Change,
  Payment,
  Member,
  Plan,
  Provider,
  Snapshot,
  names,
  providers,
  period,
  methodInfo,
  newMethod,
  money,
  describe,
  price,
  configured,
} from "@/lib/console"
import { Modal } from "@/components/Controls"
export const initial = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((t) => t[0])
    .join("")
    .toUpperCase()
export const dateLabel = (d: string) =>
  new Date(d).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })
export type Target =
  | { type: "user"; user: Member }
  | { type: "plan"; plan: Plan }
  | { type: "method"; gateway?: Gateway }
  | { type: "payment"; payment: Payment }
type Props = { data: Snapshot; edit: (t: Target) => void }
export function Brand({ id }: { id: Provider }) {
  return (
    <i className={"mark " + id} aria-hidden>
      {id === "bank" ? (
        <Landmark />
      ) : id === "stripe" ? (
        "s"
      ) : (
        <svg viewBox="0 0 32 32">
          <path d="M9 3h11c7 0 8 4 6 9-1 5-5 8-11 8h-3l-1 6H5Z" fill="#003087" />
          <path d="M14 10h10c6 0 6 5 4 9-2 4-5 5-10 5h-1l-1 6h-6Z" fill="#009cde" opacity=".88" />
          <path d="M14 10h12c-1 6-4 10-12 10h-2Z" fill="#012169" />
        </svg>
      )}
    </i>
  )
}
function Identity({ user }: { user?: Member }) {
  if (!user) return <>Removed account</>
  return (
    <div className="row identity">
      <i className={"av av" + (user.name.charCodeAt(0) % 5)}>{initial(user.name)}</i>
      <div>
        {user.name}
        <small>{user.email}</small>
      </div>
    </div>
  )
}
export function Records({
  data,
  edit,
  mode,
  all,
}: { mode: "Users" | "Transactions" | "Recent"; all?: () => void } & Props) {
  const [query, search] = useState(""),
    [page, setPage] = useState(0),
    [filter, setFilter] = useState("All")
  const users = mode === "Users",
    recent = mode === "Recent"
  const matches = (...vals: string[]) =>
    vals.join(" ").toLowerCase().includes(query.toLowerCase().trim())
  const byId = new Map(data.users.map((u) => [u.id, u]))
  const payments = data.payments.filter((p) => {
    const u = byId.get(p.owner)
    return (
      matches(p.id, u?.name || "", u?.email || "", p.provider, p.plan) &&
      (filter === "All" || p.status === filter)
    )
  })
  const members = data.users.filter(
    (u) =>
      matches(u.name, u.email, u.id) &&
      (filter === "All" || u.plan === filter || (filter === "Suspended" && u.suspended)),
  )
  const limit = recent ? 5 : 10,
    n = users ? members.length : payments.length
  const offset = Math.min(page, Math.max(0, Math.ceil(n / limit) - 1)) * limit
  const planName = (id: string) => data.plans.find((p) => p.id === id)?.name || "Credits"
  return (
    <section className="adcard adTable">
      {recent ? (
        <div className="between">
          <h2>Recent transactions</h2>
          <button className="link" onClick={all}>
            View all <ArrowRight />
          </button>
        </div>
      ) : (
        <div className="tableSearch">
          <label>
            <Search />
            <input
              type="search"
              aria-label="Search"
              placeholder={users ? "Search name or email" : "Search name, method or ID"}
              value={query}
              onChange={(e) => {
                search(e.target.value)
                setPage(0)
              }}
            />
          </label>
          <select
            value={filter}
            aria-label="Filter"
            onChange={(e) => {
              setFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="All">{users ? "All users" : "All statuses"}</option>
            {users ? (
              <>
                {data.plans.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                  </option>
                ))}
                <option>Suspended</option>
              </>
            ) : (
              <>
                <option>Paid</option>
                <option>Pending</option>
                <option>Declined</option>
              </>
            )}
          </select>
        </div>
      )}
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              {(users
                ? ["User", "Plan", "Credits", "Joined", "Status", ""]
                : ["Customer", "Plan", "Method", "Date", "Amount", "Status", ""]
              ).map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {users
              ? members.slice(offset, offset + limit).map((u) => (
                  <tr key={u.id} onClick={() => edit({ type: "user", user: u })}>
                    <td>
                      <Identity user={u} />
                    </td>
                    <td>{planName(u.plan)}</td>
                    <td>{u.credits}</td>
                    <td>{dateLabel(u.joined)}</td>
                    <td>
                      <span className={"adstatus " + (u.suspended ? "red" : "")}>
                        {u.suspended ? "Suspended" : "Active"}
                      </span>
                    </td>
                    <td>
                      <button className="iconBtn" aria-label={"Edit " + u.name}>
                        <Pencil />
                      </button>
                    </td>
                  </tr>
                ))
              : payments.slice(offset, offset + limit).map((p) => (
                  <tr key={p.id} onClick={() => edit({ type: "payment", payment: p })}>
                    <td>
                      <Identity user={byId.get(p.owner)} />
                    </td>
                    <td>{planName(p.plan)}</td>
                    <td>
                      <div className="row">
                        <Brand id={p.provider} />
                        {names[p.provider]}
                      </div>
                    </td>
                    <td>{dateLabel(p.at)}</td>
                    <td>
                      <b>{money(p.amount)}</b>
                    </td>
                    <td>
                      <span
                        className={
                          "adstatus " +
                          (p.status === "Pending" ? "orange" : p.status === "Declined" ? "red" : "")
                        }
                      >
                        {p.status}
                      </span>
                    </td>
                    <td>
                      <button aria-label={"View " + p.id} className="iconBtn">
                        <ChevronRight />
                      </button>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {!n && <p className="adEmpty">No {users ? "users" : "transactions"} to show.</p>}
      {!recent && n > 0 && (
        <div className="between pagination">
          <small>
            {offset + 1}–{Math.min(offset + limit, n)} of {n}
          </small>
          <div className="row">
            <button
              disabled={!offset}
              aria-label="Previous page"
              className="iconBtn"
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              disabled={offset + limit >= n}
              aria-label="Next page"
              className="iconBtn"
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
export function Plans({ data, edit }: Props) {
  return (
    <div className="adPlans">
      {data.plans.map((p, i) => (
        <div className="adcard" key={p.id}>
          <div className="between">
            <span className={"av av" + i}>
              <WalletCards />
            </span>
            <span className={"adstatus " + (p.enabled ? "" : "off")}>
              {p.enabled ? "Visible" : "Hidden"}
            </span>
          </div>
          <h2>{p.name}</h2>
          <h3>{price(p)}</h3>
          {describe(p).map((d) => (
            <div key={d} className="row">
              <Check />
              {d}
            </div>
          ))}
          <button className="secondary" onClick={() => edit({ type: "plan", plan: p })}>
            <Pencil /> Edit {p.name}
          </button>
        </div>
      ))}
    </div>
  )
}
export function Methods({ data, edit, ready, demo }: Props & { ready: Provider[]; demo: boolean }) {
  const available = providers.filter((p) => !data.methods.some((m) => m.id === p))
  return (
    <div className="stack">
      {data.methods.map((m) => (
        <div className="adcard gateway" key={m.id}>
          <Brand id={m.id} />
          <div>
            <h2>{m.label}</h2>
            <small>{methodInfo[m.id]}</small>
          </div>
          <span
            className={"adstatus " + (!m.enabled ? "off" : ready.includes(m.id) ? "" : "orange")}
          >
            {!m.enabled
              ? "Disabled"
              : demo
                ? "Demo enabled"
                : ready.includes(m.id)
                  ? process.env.NEXT_PUBLIC_BILLING_LIVE === "true"
                    ? "Live ready"
                    : "Sandbox ready"
                  : "Setup needed"}
          </span>
          <button className="secondary" onClick={() => edit({ type: "method", gateway: m })}>
            <Pencil />
            Configure
          </button>
        </div>
      ))}
      {available.length > 0 && (
        <section className="adcard methodList">
          <h2>Available methods</h2>
          {available.map((p) => (
            <button key={p} onClick={() => edit({ type: "method", gateway: newMethod(p) })}>
              <Brand id={p} />
              <div>
                {names[p]}
                <small>{methodInfo[p]}</small>
              </div>
              <Plus />
            </button>
          ))}
        </section>
      )}
      <div className="infoPanel">
        <ShieldCheck />
        {process.env.NEXT_PUBLIC_BILLING_LIVE === "true" ? "Live mode." : "Sandbox only."} Store
        provider credentials in the server environment. Customers can only select methods that are
        enabled and configured.
      </div>
    </div>
  )
}
export function EditModal({
  target,
  close,
  data,
  save,
  busy,
  error,
}: {
  target: Target
  close: () => void
  data: Snapshot
  save: (c: Change) => void
  busy: boolean
  error: string
}) {
  const current = target.type === "method" ? target.gateway : undefined
  const options = providers.filter((p) => !data.methods.some((m) => m.id === p))
  const [id, select] = useState<Provider>(current?.id || options[0])
  const gateway = current || newMethod(id)
  const adding = !data.methods.some((m) => m.id === id)
  const plan = target.type === "plan" ? target.plan : null
  const user = target.type === "user" ? target.user : null
  const p = target.type === "payment" ? target.payment : null
  const title = plan
    ? "Edit " + plan.name
    : user
      ? "Edit user"
      : p
        ? "Transaction details"
        : adding
          ? "Add payment method"
          : "Configure " + names[id]
  const field = (
    label: string,
    key: string,
    v: string | number,
    number = false,
    max = 1000000,
    disabled = false,
  ) => (
    <label className="field">
      {label}
      <input
        name={key}
        type={number ? "number" : "text"}
        defaultValue={v}
        disabled={disabled}
        maxLength={60}
        required
        step={key === "price" ? 0.01 : 1}
        min={key === "price" ? 1 : 0}
        max={max}
      />
    </label>
  )
  const check = (label: string, key: string, v: boolean) => (
    <label className="row">
      <input type="checkbox" name={key} defaultChecked={v} />
      {label}
    </label>
  )
  return (
    <Modal title={title} close={close}>
      {p ? (
        <div className="stack">
          <Identity user={data.users.find((u) => u.id === p.owner)} />
          {[
            ["Payment ID", p.id],
            ["Method", names[p.provider]],
            ["Date", dateLabel(p.at)],
            ["Amount", money(p.amount)],
            ["Status", p.status],
          ].map(([k, v]) => (
            <div key={k} className="between">
              <small>{k}</small>
              <b>{v}</b>
            </div>
          ))}
          {p.provider === "bank" && p.status === "Pending" && (
            <>
              <p>
                Confirm receipt of this transfer to grant Lifetime access. This records a payment.
              </p>
              <div className="row">
                <button
                  disabled={busy}
                  className="secondary"
                  onClick={() => save({ kind: "transfer", item: { id: p.id, approved: false } })}
                >
                  <X />
                  Decline
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => save({ kind: "transfer", item: { id: p.id, approved: true } })}
                >
                  <Check />
                  Approve transfer
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget),
              val = (k: string) => String(form.get(k) || "")
            if (user)
              save({
                kind: "user",
                item: {
                  id: user.id,
                  name: val("name"),
                  credits: Number(val("credits")),
                  plan: user.managed ? user.plan : (val("plan") as Member["plan"]),
                  suspended: form.has("suspended"),
                },
              })
            else if (plan)
              save({
                kind: "plan",
                item: {
                  ...plan,
                  name: val("name"),
                  credits: Number(val("credits")),
                  price: plan.id === "free" ? 0 : Math.round(100 * Number(val("price"))),
                  enabled: plan.id === "free" || form.has("enabled"),
                  limit: Number(val("limit")),
                },
              })
            else
              save({
                kind: "method",
                item: {
                  id,
                  label: val("label"),
                  enabled: form.has("enabled"),
                  instructions: val("instructions"),
                },
              })
          }}
        >
          {user ? (
            <>
              <p>{user.email}</p>
              {field("Display name", "name", user.name)}
              <label className="field">
                Plan
                <select name="plan" defaultValue={user.plan} disabled={user.managed}>
                  {data.plans.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              {user.managed && <small>Plan changes are managed through Stripe.</small>}
              {field("Remaining AI credits", "credits", user.credits, true)}
              {check("Suspend cloud access", "suspended", user.suspended)}
              <p>
                Changes take effect immediately. Assigning a plan here creates a manual entitlement
                without charging the user.
              </p>
            </>
          ) : plan ? (
            <>
              {field("Plan name", "name", plan.name)}
              {plan.id !== "free" &&
                field(
                  period[plan.id] + " price in USD",
                  "price",
                  (plan.price / 100).toFixed(2),
                  true,
                  10000,
                )}
              {field("Included AI credits", "credits", plan.credits, true)}
              {field("Cloud resume limit · 0 for unlimited", "limit", plan.limit, true, 10000)}
              {plan.id !== "free" && check("Offer this plan", "enabled", plan.enabled)}
              <p>
                Prices apply to new purchases. Existing Stripe subscriptions keep their current
                price. Storage limits apply on the next save.
              </p>
            </>
          ) : (
            <>
              {adding && (
                <label className="field">
                  Payment provider
                  <select value={id} onChange={(e) => select(e.target.value as Provider)}>
                    {options.map((v) => (
                      <option key={v} value={v}>
                        {names[v]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="stack" key={id}>
                <div className="row">
                  <Brand id={id} />
                  {methodInfo[id]}
                </div>
                {field("Checkout label", "label", gateway.label)}
                {id === "bank" ? (
                  <label className="field">
                    Transfer instructions
                    <textarea
                      maxLength={480}
                      rows={4}
                      name="instructions"
                      defaultValue={gateway.instructions}
                      placeholder="Use the simulated payment reference only."
                    />
                  </label>
                ) : (
                  <p>
                    {id === "paypal"
                      ? "Use PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET for this billing mode."
                      : "Use STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET for this billing mode."}{" "}
                    Set these on the server. Do not enter secrets here.
                  </p>
                )}
                {check("Enable for checkout", "enabled", gateway.enabled)}
              </div>
            </>
          )}
          <div className="row">
            <button type="button" className="secondary" onClick={close}>
              Cancel
            </button>
            <button className="primary" disabled={busy} type="submit">
              {busy
                ? "Saving…"
                : target.type === "method" && adding
                  ? "Add method"
                  : "Save changes"}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  )
}
