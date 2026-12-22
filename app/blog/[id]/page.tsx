import { Post, published } from "@/lib/public"
import { notFound } from "next/navigation"
import { cache } from "react"
const post = cache((id: string) => published<Post>("post", id))
type Props = { params: Promise<{ id: string }> }
export async function generateMetadata({ params }: Props) {
  const p = await post((await params).id)
  if (!p) return {}
  return {
    title: p.title,
    description: p.description || p.body.slice(0, 155),
    openGraph: { type: "article", title: p.title, description: p.description },
  }
}
export default async function Article({ params }: Props) {
  const p = await post((await params).id)
  if (!p) notFound()
  return (
    <main className="reading">
      <a href="/blog" className="link">
        ← Career journal
      </a>
      <h1>{p.title}</h1>
      <small>{new Date(p.updated).toLocaleDateString("en-US")}</small>
      <p>{p.body}</p>
      <a href="/" className="link">
        Build your resume →
      </a>
    </main>
  )
}
