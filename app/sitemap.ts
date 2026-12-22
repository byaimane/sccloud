import { Post, published } from "@/lib/public"
export const dynamic = "force-dynamic"
export default async function sitemap() {
  const url = process.env.APP_URL
  if (!url?.startsWith("https://")) return []
  const posts = await published<Post[]>("posts")
  return ["/", "/home", "/blog"]
    .map((p) => ({ url: url + p }))
    .concat((posts || []).map((p) => ({ url: url + "/blog/" + p.id, lastModified: p.updated })))
}
