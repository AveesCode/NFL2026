import type { Metadata } from "next";
import { Barlow_Condensed, Source_Sans_3 } from "next/font/google";
import { Nav } from "@/components/Nav";
import { getSessionPlayer } from "@/lib/auth";
import "./globals.css";

const display = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
});

const body = Source_Sans_3({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "NFL 2026-27 Prediction Challenge",
  description:
    "Register with email, pick playoff scores with your team, lock at kickoff, and climb the leaderboard — 5 points for exact winner + score.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const player = await getSessionPlayer();

  return (
    <html lang="en">
      <body className={`${display.variable} ${body.variable} antialiased`}>
        <div className="shell">
          <Nav playerName={player?.display_name} teamName={player?.team_name} />
          <main>{children}</main>
          <footer className="site-footer">
            <p>
              Schedule data ©{" "}
              <a
                href="https://github.com/nflverse/nflverse-data"
                target="_blank"
                rel="noreferrer"
              >
                nflverse
              </a>{" "}
              /{" "}
              <a href="https://github.com/leesharpe/nfldata" target="_blank" rel="noreferrer">
                Lee Sharpe nfldata
              </a>
              , licensed under{" "}
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
                CC BY 4.0
              </a>
              .
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}
