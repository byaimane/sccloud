import { useEffect, useState } from "react"
import {
  Check,
  CircleMinus,
  KeyRound,
  LockKeyhole,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Sparkles,
  LoaderCircle,
} from "lucide-react"
import { Modal } from "@/components/Controls"
import { client } from "@/lib/cloud"
import { Plan, demoKey, localData } from "@/lib/console"
import { modelConfig, ModelConfig, vendors, Vendor, vendorIds } from "@/lib/ai"
import "./providers.css"

const sampleKey = demoKey + ":ai"
function examples(): ModelConfig[] {
  return (["openai", "anthropic", "gemini"] as Vendor[]).map((provider, i) => ({
    provider,
    model: vendors[provider].example,
    id: crypto.randomUUID(),
    version: crypto.randomUUID(),
    plans:
      i === 0
        ? ["free", "pro", "premium", "lifetime"]
        : i === 1
          ? ["lifetime"]
          : ["pro", "premium", "lifetime"],
    cost: [1, 3, 2][i],
    enabled: true,
  }))
}
function Mark({ provider }: { provider: Vendor }) {
  const v = vendors[provider]
  return (
    <i className={"vendorIcon " + provider} style={{ backgroundColor: v.color }} aria-hidden>
      {v.mark}
    </i>
  )
}
async function call(op: string, cfg?: unknown): Promise<ModelConfig[]> {
  const token = (await client()?.auth.getSession())?.data.session?.access_token
  if (!token) throw Error("Sign in as an administrator.")
  const res = await fetch("/api/admin/ai", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ op, cfg }),
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error || "Unable to save this provider.")
  return data.models
}
export function AIProviders({
  demo,
  plans,
  refresh,
  notify,
}: {
  demo: boolean
  plans: Plan[]
  refresh: () => void
  notify: (s: string) => void
}) {
  const [list, set] = useState<ModelConfig[]>([]),
    [loading, load] = useState(true),
    [saving, wait] = useState(false)
  const [error, warn] = useState(""),
    [target, edit] = useState<ModelConfig | "new">()
  const [provider, choose] = useState<Vendor>("openai")
  const [deleting, confirmDelete] = useState(false)
  const selected = target === "new" ? undefined : target
  useEffect(() => {
    let active = true
    async function fetchModels() {
      try {
        const items: ModelConfig[] = demo
          ? JSON.parse(localStorage.getItem(sampleKey) || "null") || examples()
          : await call("admin")
        if (active) set(items)
      } catch {
        if (active) warn("Could not load AI providers. Refresh to retry.")
      } finally {
        if (active) load(false)
      }
    }
    fetchModels()
    return () => {
      active = false
    }
  }, [demo])
  function show(item?: ModelConfig, v: Vendor = "openai") {
    confirmDelete(false)
    warn("")
    edit(item || "new")
    choose(item?.provider || v)
  }
  function close() {
    if (!saving) {
      edit(undefined)
      warn("")
      confirmDelete(false)
    }
  }
  async function change(form?: FormData) {
    warn("")
    const remove = !form
    if (!selected && remove) return
    const parsed = form
      ? modelConfig.safeParse({
          id: selected?.id,
          version: selected?.version,
          provider,
          model: form.get("model"),
          cost: Number(form.get("cost")),
          enabled: form.has("enabled"),
          plans: form.getAll("plans"),
        })
      : null
    if (parsed && !parsed.success) {
      warn(parsed.error.issues[0].message)
      return
    }
    const config = parsed?.data
    if (
      config &&
      list.some((m) => m.id !== selected?.id && m.provider === provider && m.model === config.model)
    ) {
      warn("This model is already configured.")
      return
    }
    wait(true)
    try {
      let next: ModelConfig[]
      if (demo) {
        next = list.filter((m) => m.id !== selected?.id)
        if (config)
          next.push({
            ...config,
            id: selected?.id || crypto.randomUUID(),
            version: crypto.randomUUID(),
          })
        const state = localData()
        state.events.unshift({
          actor: state.email,
          title: (remove ? "Removed" : "Saved") + " AI model · " + vendors[provider].name,
          at: new Date().toISOString(),
        })
        localStorage.setItem(sampleKey, JSON.stringify(next))
        localStorage.setItem(demoKey, JSON.stringify(state))
      } else {
        const key = String(form?.get("apiKey") || "").trim()
        next = await call(
          remove ? "remove" : "save",
          remove
            ? { id: selected!.id, version: selected!.version }
            : { ...config, ...(key ? { key } : {}) },
        )
      }
      set(next)
      edit(undefined)
      confirmDelete(false)
      refresh()
      notify((remove ? "Model removed" : "AI model saved") + (demo ? " in this demo" : ""))
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <section className="adcard modelList">
        <div className="between modelHeading">
          <div>
            <h2>Model access</h2>
            <small>Choose which models each plan can use and set the credit cost per draft.</small>
          </div>
          <button className="primary" onClick={() => show()}>
            <Plus />
            Add provider
          </button>
        </div>
        {loading ? (
          <div className="adEmpty">
            <LoaderCircle className="animate-spin" />
          </div>
        ) : list.length ? (
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>Provider & model</th>
                  {plans.map((p) => (
                    <th key={p.id}>{p.name}</th>
                  ))}
                  <th>Credits</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <div className="row">
                        <Mark provider={m.provider} />
                        <div>
                          <b>{vendors[m.provider].name}</b>
                          <small>{m.model}</small>
                        </div>
                      </div>
                    </td>
                    {plans.map((p) => (
                      <td key={p.id} data-label={p.name}>
                        {m.plans.includes(p.id) ? (
                          <span className="accessYes" aria-label="Included">
                            <Check />
                          </span>
                        ) : (
                          <CircleMinus aria-label="Excluded" />
                        )}
                      </td>
                    ))}
                    <td data-label="Credits">{m.cost}</td>
                    <td>
                      <span className={"adstatus " + (m.enabled ? "" : "off")}>
                        {m.enabled ? "Enabled" : "Disabled"}
                      </span>
                    </td>
                    <td>
                      <button
                        className="iconBtn"
                        aria-label={"Edit " + m.model}
                        onClick={() => show(m)}
                      >
                        <Pencil />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="adEmpty">
            Connect a provider below to make your first model available.
          </div>
        )}
        {!target && error && <p className="error adEmpty">{error}</p>}
      </section>
      <div className="providerTitle">
        <h2>Available providers</h2>
        <small>Add more models from the same provider at any time.</small>
      </div>
      <section className="vendorGrid">
        {vendorIds.map((v) => {
          const n = list.filter((m) => m.provider === v).length
          return (
            <button key={v} className="adcard" onClick={() => show(undefined, v)}>
              <Mark provider={v} />
              <div>
                {vendors[v].name}
                <small>
                  {n ? n + " model" + (n > 1 ? "s" : "") + " configured" : "Connect API"}
                </small>
              </div>
              <Plus />
            </button>
          )
        })}
      </section>
      <div className="infoPanel">
        <ShieldCheck />
        {demo
          ? "Sample mode uses simulated connections. API key entry is disabled and no requests go to providers."
          : "API keys are encrypted in Supabase Vault. Only successful drafts use credits. Enabling a model can incur charges on your provider account."}
      </div>
      {target && (
        <Modal
          title={deleting ? "Remove AI model" : selected ? "Edit AI model" : "Add AI provider"}
          close={close}
        >
          {deleting ? (
            <div className="stack">
              <p>
                Remove {selected?.model} and its saved key? Users will lose access to this model.
                You can revoke the key separately with {vendors[provider].name}.
              </p>
              <div className="row">
                <button className="secondary" onClick={() => confirmDelete(false)}>
                  Cancel
                </button>
                <button className="primary" disabled={saving} onClick={() => change()}>
                  Remove model
                </button>
              </div>
            </div>
          ) : (
            <form
              className="stack modelEdit"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault()
                change(new FormData(e.currentTarget))
              }}
            >
              <label className="field">
                Provider
                <select
                  value={provider}
                  disabled={!!selected || saving}
                  onChange={(e) => choose(e.target.value as Vendor)}
                >
                  {vendorIds.map((v) => (
                    <option key={v} value={v}>
                      {vendors[v].name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="stack" key={provider}>
                <label className="field">
                  Model ID
                  <input
                    type="text"
                    required
                    name="model"
                    defaultValue={selected?.model || vendors[provider].example}
                    maxLength={120}
                  />
                </label>
                <label className="field">
                  <span className="row">
                    <KeyRound />
                    API key
                  </span>
                  <input
                    type="password"
                    name="apiKey"
                    autoComplete="new-password"
                    disabled={demo}
                    minLength={8}
                    maxLength={2048}
                    placeholder={
                      demo
                        ? "Sample mode · disabled"
                        : selected
                          ? "Leave blank to keep the current key"
                          : "Enter your " + vendors[provider].name + " key"
                    }
                    required={!selected && !demo}
                  />
                </label>
                {!demo && (
                  <small className="row">
                    <LockKeyhole />
                    Stored in Vault. The dashboard cannot display saved keys.
                  </small>
                )}
              </div>
              <fieldset>
                <legend>Allow access for</legend>
                <div className="tierChecks">
                  {plans.map((p) => (
                    <label key={p.id}>
                      <input
                        type="checkbox"
                        name="plans"
                        value={p.id}
                        defaultChecked={selected ? selected.plans.includes(p.id) : p.id !== "free"}
                      />
                      {p.name}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="field">
                Credits per successful draft
                <input
                  name="cost"
                  type="number"
                  min="1"
                  max="1000"
                  required
                  defaultValue={selected?.cost ?? 1}
                />
              </label>
              <label className="row">
                <input type="checkbox" name="enabled" defaultChecked={selected?.enabled ?? true} />
                Enable this model
              </label>
              <div className="between">
                {selected ? (
                  <button
                    type="button"
                    className="remove"
                    disabled={saving}
                    onClick={() => confirmDelete(true)}
                  >
                    <Trash2 />
                    Remove
                  </button>
                ) : (
                  <button type="button" className="secondary" onClick={close}>
                    Cancel
                  </button>
                )}
                <button disabled={saving} className="primary">
                  <Sparkles />
                  {saving ? "Saving…" : selected ? "Save changes" : "Add model"}
                </button>
              </div>
            </form>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </Modal>
      )}
    </>
  )
}
