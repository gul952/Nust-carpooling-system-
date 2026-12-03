import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import { APP_NAME } from "@/config/app";
import { MapStage } from "@/components/stage/MapStage";
import "./globals.css";

// Self-hosted fonts (files live in ./fonts), so nothing is requested from Google at runtime.
const serif = localFont({
  src: [
    { path: "./fonts/newsreader-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/newsreader-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/newsreader-latin-700-normal.woff2", weight: "700", style: "normal" },
    { path: "./fonts/newsreader-latin-600-italic.woff2", weight: "600", style: "italic" },
  ],
  variable: "--font-serif-face",
  display: "swap",
});

const sans = localFont({
  src: [
    {
      path: "./fonts/libre-franklin-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/libre-franklin-latin-500-normal.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "./fonts/libre-franklin-latin-600-normal.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "./fonts/libre-franklin-latin-700-normal.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-sans-face",
  display: "swap",
});

const DESCRIPTION =
  "A NUST-exclusive carpool matching platform. Find students travelling your way.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: DESCRIPTION,
  // Link previews (chat apps, social media) show a proper title and description.
  openGraph: {
    title: APP_NAME,
    description: DESCRIPTION,
    type: "website",
    siteName: APP_NAME,
  },
  twitter: { card: "summary", title: APP_NAME, description: DESCRIPTION },
};

export const viewport: Viewport = { themeColor: "#0e3b5f" };

// Runs before the first paint: motion is ON for everyone by default. It is off only if the student
// chose "off" (saved in this browser) or, when they have not chosen, their device asks for reduced motion.
const MOTION_SCRIPT = `(function(){try{var m=localStorage.getItem("nc-motion");var r=window.matchMedia("(prefers-reduced-motion: reduce)").matches;document.documentElement.dataset.motion=(m==="off"||(m===null&&r))?"off":"on"}catch(e){document.documentElement.dataset.motion="on"}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-motion="on"
      suppressHydrationWarning
      className={`${serif.variable} ${sans.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: MOTION_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <Suspense fallback={null}>
          <MapStage />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
