import type { MetadataRoute } from "next";

/**
 * Tells search engines what they may index: the public pages only. Signed-in pages and the API
 * are private (they would only show a login redirect anyway).
 */
export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/how-it-works", "/login", "/register"],
        disallow: [
          "/api/",
          "/dashboard",
          "/matches",
          "/requests",
          "/trips",
          "/profile",
          "/admin",
          "/verify",
          "/reset-password",
        ],
      },
    ],
    host: base,
  };
}
