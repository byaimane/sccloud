import { Post, published } from "@/lib/public"
export const dynamic = "force-dynamic"
export const metadata = {
  title: "Career journal | ResumeCraft AI",
  description:
    "Practical guidance for writing resumes, preparing for interviews and finding your next role.",
}
export default async function Blog() {
  const posts = await published<Post[]>("posts")
  return (
    <main className="reading stack">
      <a className="link" href="/home">
        ← ResumeCraft AI
      </a>
      <h1>Career journal</h1>
      {!posts?.length && (
        <article>
          <h2>Three checks before you apply</h2>
          <p>
            Use the employer’s name for your role when it fits your experience. Put a measurable
            outcome in the first bullet. Copy the text out of your PDF to make sure the reading
            order makes sense.
          </p>
          <a href="/" className="link">
            Review your resume →
          </a>
        </article>
      )}
      {posts?.map((p) => (
        <article key={p.id}>
          <small>{new Date(p.updated).toLocaleDateString("en-US")}</small>
          <h2>
            <a href={"/blog/" + p.id}>{p.title}</a>
          </h2>
          <p>{p.description}</p>
          <a className="link" href={"/blog/" + p.id}>
            Read article →
          </a>
        </article>
      ))}
    </main>
  )
}
