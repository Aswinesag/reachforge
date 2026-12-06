import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ReachForge — Career Networking & Founder Outreach",
    template: "%s | ReachForge",
  },
  description:
    "Evidence-backed startup discovery, founder compatibility matching, and personalised cold-email drafting for Indian startup career outreach.",
  applicationName: "ReachForge",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full bg-background text-foreground font-sans flex flex-col selection:bg-primary/10 selection:text-foreground">
        {children}
      </body>
    </html>
  );
}
