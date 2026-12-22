const base =
  process.env.NEXT_PUBLIC_BILLING_LIVE === "true"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com"
export async function paypal() {
  const basic = Buffer.from(
    process.env.PAYPAL_CLIENT_ID + ":" + process.env.PAYPAL_CLIENT_SECRET,
  ).toString("base64")
  const login = await fetch(base + "/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + basic,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  })
  if (!login.ok) throw Error("PayPal login failed.")
  const { access_token } = await login.json()
  return async (path: string, body?: unknown, requestId?: string) => {
    const result = await fetch(base + "/v2/checkout/orders" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + access_token,
        "Content-Type": "application/json",
        Prefer: "return=representation",
        ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    })
    if (!result.ok) throw Error("PayPal request failed.")
    return result.json()
  }
}
