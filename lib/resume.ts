import { z } from "zod"
export const templates = [
  "Modern",
  "Minimalist",
  "Corporate",
  "Creative",
  "Executive",
  "Student",
  "Fresher",
  "Software Engineer",
  "Healthcare",
  "Academic",
  "Classic",
  "ATS",
] as const
export const colors = ["#2e5be8", "#162b49", "#0d9488", "#8054d8", "#df6474"]
export const fields = {
  first: "First name",
  last: "Last name",
  role: "Job title",
  email: "Email",
  phone: "Phone",
  city: "Location",
  website: "Website",
  linkedin: "LinkedIn",
  extra: "Additional link",
}
export type Field = keyof typeof fields
export const kinds = [
  "summary",
  "experience",
  "education",
  "skills",
  "projects",
  "certifications",
  "languages",
  "achievements",
  "custom",
] as const
export type Kind = (typeof kinds)[number]
export const titles: Record<Kind, string> = {
  summary: "Professional summary",
  experience: "Work experience",
  education: "Education",
  skills: "Skills",
  projects: "Projects",
  certifications: "Certifications",
  languages: "Languages",
  achievements: "Achievements",
  custom: "Custom section",
}
const short = z.string().max(180)
const recordSchema = z.object({
  title: short,
  org: short,
  city: short,
  date: short,
  body: z.string().max(10000),
})
const sectionSchema = z.object({
  id: short,
  kind: z.enum(kinds),
  title: short,
  text: z.string().max(15000),
  items: z.array(recordSchema).max(50),
})
export const fonts = ["Inter Variable", "Manrope Variable", "Lora", "Arial", "Georgia"] as const
export const schema = z.object({
  id: short,
  title: short,
  photo: z
    .string()
    .max(850000)
    .regex(/^(?:|\/sample.png|data:image\/(?:jpeg|png);base64,[a-zA-Z0-9+/=]+)$/),
  person: z.record(z.enum(Object.keys(fields) as Field[]), short),
  sections: z.array(sectionSchema).max(25),
  template: z.enum(templates),
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  font: z.enum(fonts),
  size: z.number().min(12).max(19),
  space: z.number().min(1.2).max(1.9),
  margin: z.number().min(24).max(80),
  format: z.enum(["A4", "Letter"]),
})
export type CV = z.infer<typeof schema>
export type Section = z.infer<typeof sectionSchema>
export type Entry = z.infer<typeof recordSchema>
export const emptyItem = (): Entry => ({ title: "", org: "", city: "", date: "", body: "" })
export function section(kind: Kind, id: string = crypto.randomUUID()): Section {
  return {
    id,
    kind,
    title: titles[kind],
    items: ["summary", "skills", "languages", "custom", "achievements"].includes(kind)
      ? []
      : [emptyItem()],
    text: "",
  }
}
export function blank(id: string = crypto.randomUUID()): CV {
  return {
    id,
    title: "Untitled resume",
    photo: "",
    person: {
      first: "",
      last: "",
      email: "",
      phone: "",
      role: "",
      website: "",
      city: "",
      linkedin: "",
      extra: "",
    },
    sections: kinds.slice(0, 4).map((k) => section(k, k)),
    template: "Modern",
    font: "Inter Variable",
    color: colors[0],
    space: 1.52,
    size: 15,
    margin: 51,
    format: "A4",
  }
}
export const sample = blank("example")
sample.title = "Product Designer Resume"
sample.person = {
  first: "Olivia",
  last: "Bennett",
  role: "Senior Product Designer",
  email: "olivia.bennett@gmail.com",
  phone: "(415) 555-0128",
  city: "San Francisco, CA",
  website: "oliviabennett.design",
  linkedin: "",
  extra: "",
}
sample.photo = "/sample.png"
sample.sections[0].text =
  "Product designer with 6+ years of experience creating intuitive digital experiences for SaaS and consumer products. Passionate about turning complex problems into simple, accessible solutions that drive business growth."
sample.sections[1].items = [
  {
    title: "Senior Product Designer",
    org: "Figma",
    city: "San Francisco, CA",
    date: "Jan 2022 – Present",
    body: "Led the redesign of the onboarding experience, increasing activation by 32% and reducing time to value for new users.\nPartnered with product managers and engineers to ship 12+ features used by over 2 million designers.\nBuilt and maintained a design system with 80+ reusable components.",
  },
  {
    title: "Product Designer",
    org: "Dropbox",
    city: "San Francisco, CA",
    date: "Jun 2019 – Dec 2021",
    body: "Designed collaborative workflows for web and mobile, improving team engagement by 24%.\nConducted user interviews and usability tests to guide product decisions.",
  },
]
sample.sections[2].items = [
  {
    title: "BFA in Interaction Design",
    org: "California College of the Arts",
    city: "San Francisco, CA",
    date: "2015 – 2019",
    body: "",
  },
]
sample.sections[3].text =
  "Product design, User research, Prototyping, Design systems, Figma, Usability testing"
export function styleFor(template: CV["template"]): Partial<CV> {
  return {
    template,
    font:
      template === "Executive" || template === "Academic"
        ? "Lora"
        : template === "Classic"
          ? "Georgia"
          : template === "Creative"
            ? "Manrope Variable"
            : template === "ATS"
              ? "Arial"
              : "Inter Variable",
    color: [
      colors[0],
      "#344050",
      colors[1],
      colors[3],
      "#795834",
      "#37599e",
      "#ad4c28",
      "#2b5664",
      colors[2],
      "#6d2b41",
      "#222222",
      "#111111",
    ][templates.indexOf(template)],
  }
}
export function checks(cv: CV) {
  const p = cv.person,
    find = (k: Kind) => cv.sections.find((s) => s.kind === k),
    work = find("experience")?.items || []
  return [
    ["Include your full name", !!p.first.trim() && !!p.last.trim()],
    ["Enter a job title", !!p.role.trim()],
    ["Add a contact email", /\S+@\S+\.\S+/.test(p.email)],
    ["Add a phone number", p.phone.replace(/\D/g, "").length >= 7],
    ["Add a summary of 50+ characters", (find("summary")?.text.trim().length || 0) >= 50],
    ["Include a job with dates and employer", work.some((i) => i.title && i.org && i.date)],
    ["Describe an outcome with a number", work.some((i) => /\d/.test(i.body))],
    ["List your education", !!find("education")?.items.some((i) => i.title && i.org)],
    [
      "List at least three skills",
      (find("skills")
        ?.text.split(",")
        .filter((t) => t.trim()).length || 0) >= 3,
    ],
    ["Link your LinkedIn profile", !!p.linkedin.trim()],
  ] as const
}
export function toText(c: CV) {
  return [
    c.person.role,
    ...c.sections.flatMap((s) => [
      s.title,
      s.text,
      ...s.items.flatMap((i) => [i.title, i.org, i.date, i.body]),
    ]),
  ]
    .filter(Boolean)
    .join("\n")
}
