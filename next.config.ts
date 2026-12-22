import type { NextConfig } from "next"
const config: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: process.env.CODEX_PREVIEW_HOST ? [process.env.CODEX_PREVIEW_HOST] : [],
  serverExternalPackages: ["playwright-core", "@sparticuz/chromium"],
  outputFileTracingIncludes: {
    "/api/pdf": [
      "./public/sample.png",
      "./app/paper.css",
      "./node_modules/@fontsource*/**/files/*-latin-*.woff2",
      "./node_modules/@sparticuz/chromium/bin/**",
    ],
  },
  experimental: { cpus: 3 },
}
export default config
