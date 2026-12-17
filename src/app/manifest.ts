import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ChapterAtoZ — LEARN • PRACTICE • GROW",
    short_name: "ChapterAtoZ",
    description:
      "Discover reading rooms and study spaces, and manage seats, shifts, memberships, payments and student enquiries with ChapterAtoZ Libraries.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#F7F7F5",
    theme_color: "#365CFF",
    categories: ["education", "productivity", "business"],
    icons: [
      {
        src: "/brand/chapteratoz/favicon-180x180.png",
        sizes: "180x180",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/chapteratoz/favicon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/chapteratoz/favicon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/brand/chapteratoz/favicon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
