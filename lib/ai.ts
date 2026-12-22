import { z } from "zod"
import { tiers } from "./console"

export const vendors = {
  openai: { name: "OpenAI", example: "gpt-4.1-mini", color: "#087e69", mark: "O" },
  anthropic: { name: "Anthropic", example: "claude-sonnet-4-6", color: "#c66036", mark: "A" },
  gemini: { name: "Google Gemini", example: "gemini-2.5-flash", color: "#3877dc", mark: "G" },
  groq: { name: "Groq", example: "llama-3.3-70b-versatile", color: "#df5226", mark: "g" },
  mistral: { name: "Mistral AI", example: "mistral-small-latest", color: "#c27a0b", mark: "M" },
  deepseek: { name: "DeepSeek", example: "deepseek-chat", color: "#4954e2", mark: "D" },
}
export type Vendor = keyof typeof vendors
export const vendorIds = Object.keys(vendors) as Vendor[]
export const modelConfig = z.object({
  id: z.uuid().optional(),
  version: z.uuid().optional(),
  provider: z.enum(vendorIds),
  model: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}$/, "Enter a model ID with no spaces or slashes."),
  cost: z.number().int().min(1).max(1000),
  plans: z.array(z.enum(tiers)).min(1, "Select at least one plan.").max(4),
  enabled: z.boolean(),
})
export type ModelConfig = z.infer<typeof modelConfig> & { id: string; version: string }
export type ModelOption = Omit<ModelConfig, "plans" | "enabled">
export const tasks = [
  "Professional summary",
  "Experience bullets",
  "Improve grammar",
  "Suggest skills",
  "Cover letter",
  "Resume review",
  "Job match",
  "Tailor resume",
  "Interview practice",
  "LinkedIn profile",
  "Translate resume",
] as const
