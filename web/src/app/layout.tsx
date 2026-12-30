import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import { SceneStage } from "@/components/three/Scene3D";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const APP_DESCRIPTION =
  "MDIP predicts which WBS tasks will slip before a work cell stalls, explains why, and routes the fix to a human for approval. Critical-path scheduling, XGBoost delay-risk scoring and a cited SOP copilot for project-based manufacturers.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://mdip-ecru.vercel.app"),
  title: "MDIP: Manufacturing Decision Intelligence",
  description: APP_DESCRIPTION,
  openGraph: {
    title: "MDIP: Manufacturing Decision Intelligence",
    description: APP_DESCRIPTION,
    type: "website",
    siteName: "MDIP",
  },
  twitter: {
    card: "summary_large_image",
    title: "MDIP: Manufacturing Decision Intelligence",
    description: APP_DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${poppins.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        {children}
        <SceneStage />
      </body>
    </html>
  );
}
