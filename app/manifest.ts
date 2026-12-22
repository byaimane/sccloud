import type { MetadataRoute } from "next"
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ResumeCraft AI",
    short_name: "ResumeCraft",
    description: "Edit your CV and track job applications.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#2e5be8",
    icons: [192, 512].map((size) => ({
      src: "/app-" + size + ".png",
      type: "image/png",
      sizes: size + "x" + size,
    })),
  }
}
