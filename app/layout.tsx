import "@fontsource-variable/inter"
import "@fontsource-variable/manrope"
import "@fontsource/lora/400.css"
import "@fontsource/lora/700.css"
import "./globals.css"
import "./paper.css"
export const metadata = {
  title: "ResumeCraft AI — Online Resume Builder",
  description:
    "Build, personalize and export a professional CV. Start with a free template, edit it live and save as a PDF.",
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
