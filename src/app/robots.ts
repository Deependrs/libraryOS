import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/libraries", "/register", "/login", "/student/login", "/privacy", "/terms"],
        disallow: ["/app", "/staff", "/admin", "/student", "/api/"],
      },
    ],
    sitemap: "https://libraryos-india.vercel.app/sitemap.xml",
  };
}
