import { ImageResponse } from "next/og";

export const alt = "Diagnos by Rhema Data — Diagnóstico de maturidade de dados";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BAR_LEVELS = [0.3, 0.48, 0.66, 0.84, 1] as const;

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          backgroundColor: "#F8F7FC",
          color: "#3B1F6B",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 56 }}>
            {BAR_LEVELS.map((level) => (
              <div
                key={level}
                style={{
                  width: 8,
                  height: Math.round(56 * level),
                  borderRadius: 4,
                  backgroundImage: "linear-gradient(180deg, #9682BD 0%, #3B1F6B 100%)",
                }}
              />
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: 38, fontWeight: 600, letterSpacing: "-0.032em" }}>
              Diagnos
            </span>
            <span style={{ fontSize: 20, fontWeight: 500, color: "rgba(51,51,51,0.7)" }}>
              by Rhema Data
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              fontSize: 68,
              fontWeight: 600,
              lineHeight: 1.08,
              letterSpacing: "-0.032em",
              maxWidth: 980,
            }}
          >
            Quanto os seus dados já falam?
          </div>
          <div style={{ fontSize: 28, color: "#4A2C7D" }}>
            Diagnóstico de maturidade de dados
          </div>
        </div>
      </div>
    ),
    size,
  );
}
