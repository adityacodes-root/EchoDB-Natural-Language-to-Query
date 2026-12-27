import "./globals.css";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { ThemeProvider } from "next-themes";
import { Metadata } from "next";
import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = {
  title: "EchoDB - Natural Language SQL",
  description:
    "Query datasets in natural language, explore visual results, and inspect the SQL behind every answer.",
  icons: {
    icon: [
      { url: "/logos/favicon.ico", sizes: "48x48", type: "image/x-icon" },
      { url: "/logos/icon.svg", sizes: "256x256", type: "image/svg+xml" },
    ],
    apple: [
      { url: "/logos/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/logos/site.webmanifest",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${GeistSans.className} ${GeistMono.variable}`}>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
