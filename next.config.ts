import type { NextConfig } from "next";

const config: NextConfig = {
  output: process.env.KIRA_STANDALONE === "1" ? "standalone" : undefined,
  serverExternalPackages: ["pdfmake", "docx", "sharp"],
  outputFileTracingIncludes: { "/api": ["./public/fonts/*.ttf"] },
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; " +
              (process.env.KIRA_SUPABASE_URL
                ? "connect-src 'self' " + new URL(process.env.KIRA_SUPABASE_URL).origin + "; "
                : "") +
              "script-src 'self' 'unsafe-inline' " +
              (process.env.NODE_ENV === "development" ? "'unsafe-eval'" : "") +
              "; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
          },
        ],
      },
    ];
  },
};
export default config;
