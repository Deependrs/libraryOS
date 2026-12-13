import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  ...(process.env.VERCEL ? {} : { output: "standalone" }),
  serverExternalPackages: ["@node-rs/argon2", "pdfkit", "exceljs"],
  images: {
    unoptimized: true,
  },
};

export default withNextIntl(nextConfig);
