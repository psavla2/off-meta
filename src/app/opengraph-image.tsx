import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "Off-Meta — Daily League of Legends Rare-Answer Trivia";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const loadFont = (name: string) =>
  readFile(join(process.cwd(), "assets/fonts", name));

const fontsPromise = Promise.all([
  loadFont("inter-latin-400-normal.woff"),
  loadFont("inter-latin-600-normal.woff"),
  loadFont("cinzel-latin-700-normal.woff"),
]);

const TIERS = [
  { label: "IRON", lp: "+5", color: "#8a8580" },
  { label: "SILVER", lp: "+15", color: "#b9c4cf" },
  { label: "GOLD", lp: "+25", color: "#e2b85c" },
  { label: "DIAMOND", lp: "+50", color: "#7d9bff" },
  { label: "MASTER", lp: "+75", color: "#c06ef0" },
  { label: "CHALLENGER", lp: "+100", color: "#ffe39a" },
];

export default async function OpenGraphImage() {
  const [inter400, inter600, cinzel700] = await fontsPromise;

  return new ImageResponse(
    (
      <div
        style={{
          width: 1200,
          height: 630,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "72px 84px",
          backgroundColor: "#0a1628",
          backgroundImage:
            "radial-gradient(circle at 80% 35%, #1d3557 0%, #0d1a2e 48%, #07101f 100%)",
          color: "#f0e6d2",
          fontFamily: "Inter",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            fontSize: 18,
            fontWeight: 600,
            letterSpacing: 4,
            color: "#0ac8b9",
            marginBottom: 18,
          }}
        >
          DAILY LEAGUE OF LEGENDS TRIVIA
        </div>

        <div
          style={{
            fontFamily: "Cinzel",
            fontWeight: 700,
            fontSize: 96,
            letterSpacing: 4,
            color: "#e2b85c",
            lineHeight: 1.02,
          }}
        >
          OFF-META
        </div>

        <div
          style={{
            fontSize: 30,
            color: "#c8c2b4",
            marginTop: 22,
            maxWidth: 820,
            lineHeight: 1.4,
          }}
        >
          Seven League prompts a day. Popular answers score Iron. Pick what nobody else would.
        </div>

        <div style={{ display: "flex", gap: 14, marginTop: 48 }}>
          {TIERS.map((t) => (
            <div
              key={t.label}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "12px 18px",
                borderRadius: 12,
                backgroundColor: "rgba(15, 32, 53, 0.9)",
                border: `1.5px solid ${t.color}`,
                minWidth: 138,
              }}
            >
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  letterSpacing: 2,
                  color: t.color,
                }}
              >
                {t.label}
              </div>
              <div
                style={{
                  fontSize: 22,
                  fontWeight: 600,
                  color: "#f0e6d2",
                  marginTop: 4,
                }}
              >
                {`${t.lp} LP`}
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Inter", data: inter400, weight: 400 },
        { name: "Inter", data: inter600, weight: 600 },
        { name: "Cinzel", data: cinzel700, weight: 700 },
      ],
    }
  );
}
