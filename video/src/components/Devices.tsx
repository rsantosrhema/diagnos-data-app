import type { ReactNode } from "react";
import { Img, staticFile, useCurrentFrame } from "remotion";
import { alpha, color, shadow, unit } from "../brand";
import { settle } from "../motion";
import manifest from "../../public/screens/manifest.json";

export type ShotId = keyof typeof manifest;
type Box = { x: number; y: number; w: number; h: number };

export function shotOf(id: ShotId) {
  return manifest[id] as { file: string; viewport: { width: number; height: number }; boxes: Record<string, Box> };
}

export type CameraKey = {
  at: number;
  zoom: number;
  // Caixa (nome no manifest.json) ou ponto em px CSS do viewport capturado
  focus?: string | { x: number; y: number };
};

export type Mark = { at: number; box: string; tone?: "primary" | "red" | "teal"; pad?: number; until?: number };

type ScreenProps = {
  shot: ShotId;
  width: number;
  camera?: CameraKey[];
  marks?: Mark[];
  // Altura (fração da tela) onde o foco da câmera fica; <0,5 quando a base da tela está cortada
  anchorY?: number;
};

const toneColor = { primary: color.primary, red: color.red, teal: color.teal } as const;

// Caixa por nome; "a+b" é a união de duas caixas (ex.: as 5 opções de nível)
export function boxOf(shot: ReturnType<typeof shotOf>, name: string): Box {
  const parts = name.split("+").map((n) => {
    const b = shot.boxes[n];
    if (!b) throw new Error(`caixa "${n}" não existe no manifest (${shot.file})`);
    return b;
  });
  const x = Math.min(...parts.map((b) => b.x));
  const y = Math.min(...parts.map((b) => b.y));
  const r = Math.max(...parts.map((b) => b.x + b.w));
  const bt = Math.max(...parts.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: bt - y };
}

function centerOf(shot: ReturnType<typeof shotOf>, focus: CameraKey["focus"]) {
  if (!focus) return { x: shot.viewport.width / 2, y: shot.viewport.height / 2 };
  if (typeof focus === "string") {
    const b = boxOf(shot, focus);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  }
  return focus;
}

// Uma captura real, com câmera (aproximação suave) e contorno no elemento citado.
// Nada dentro da tela se mexe: só a câmera e o contorno.
export function Screen({ shot: id, width, camera = [], marks = [], anchorY = 0.5 }: ScreenProps) {
  const frame = useCurrentFrame();
  const shot = shotOf(id);
  const vw = shot.viewport.width;
  const s = width / vw;
  const height = shot.viewport.height * s;

  const keys = camera.length ? camera : [{ at: 0, zoom: 1 }];
  let zoom = keys[0].zoom;
  let c = centerOf(shot, keys[0].focus);
  for (let i = 1; i < keys.length; i++) {
    const t = settle(frame, keys[i].at, unit.camera);
    const n = centerOf(shot, keys[i].focus);
    zoom = zoom + (keys[i].zoom - zoom) * t;
    c = { x: c.x + (n.x - c.x) * t, y: c.y + (n.y - c.y) * t };
  }
  const k = s * zoom;
  const imgH = shot.viewport.height * k;
  let ox = width / 2 - c.x * k;
  let oy = height * anchorY - c.y * k;
  ox = Math.min(0, Math.max(width - vw * k, ox));
  oy = Math.min(0, Math.max(height - imgH, oy));

  return (
    <div style={{ position: "relative", width, height, overflow: "hidden", background: color.paper }}>
      <Img
        src={staticFile(shot.file)}
        style={{ position: "absolute", left: ox, top: oy, width: vw * k, height: imgH }}
      />
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        {marks.map((m, i) => {
          if (frame < m.at || (m.until !== undefined && frame >= m.until)) return null;
          const b = boxOf(shot, m.box);
          const pad = (m.pad ?? 8) * k;
          const x = ox + b.x * k - pad;
          const y = oy + b.y * k - pad;
          const w = b.w * k + pad * 2;
          const h = b.h * k + pad * 2;
          const r = Math.min(18 * k, h / 2);
          const perim = 2 * (w + h);
          const t = settle(frame, m.at, unit.enter);
          const stroke = toneColor[m.tone ?? "primary"];
          return (
            <g key={i}>
              <rect x={x} y={y} width={w} height={h} rx={r} fill={alpha(stroke, 0.06 * t)} />
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={r}
                fill="none"
                stroke={stroke}
                strokeWidth={Math.max(5, 3 * k)}
                strokeDasharray={perim}
                strokeDashoffset={perim * (1 - t)}
                strokeLinecap="round"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Celular simples nas cores da marca
export function Phone({ width, children }: { width: number; children: ReactNode }) {
  const bezel = width * 0.035;
  const screenW = width - bezel * 2;
  return (
    <div
      style={{
        width,
        padding: bezel,
        borderRadius: width * 0.14,
        background: color.institutional,
        boxShadow: shadow.device,
        position: "relative",
      }}
    >
      <div style={{ borderRadius: width * 0.11, overflow: "hidden", width: screenW, position: "relative" }}>{children}</div>
    </div>
  );
}

// Notebook simples nas cores da marca
export function Laptop({ width, children }: { width: number; children: ReactNode }) {
  const bezel = width * 0.025;
  return (
    <div style={{ width, position: "relative" }}>
      <div
        style={{
          margin: `0 ${width * 0.07}px`,
          padding: bezel,
          paddingBottom: bezel * 1.4,
          borderRadius: `${width * 0.03}px ${width * 0.03}px 0 0`,
          background: color.institutional,
          boxShadow: shadow.device,
        }}
      >
        <div style={{ overflow: "hidden", borderRadius: width * 0.008 }}>{children}</div>
      </div>
      <div
        style={{
          height: width * 0.035,
          borderRadius: `0 0 ${width * 0.04}px ${width * 0.04}px`,
          background: `linear-gradient(${color.lavender}, ${color.lavenderElevated})`,
          boxShadow: `0 ${width * 0.02}px ${width * 0.04}px ${alpha(color.institutional, 0.18)}`,
        }}
      />
    </div>
  );
}

// Página do relatório PDF (gerada pelo gerador real do app, renderizada a 4×).
// `region` é o recorte em pontos da página A4 (595×842): a "câmera" sobre a página.
export const A4 = { w: 595.28, h: 841.89 };

export function ReportPage({
  file,
  width,
  region = { x: 0, y: 0, w: A4.w, h: A4.h },
}: {
  file: string;
  width: number;
  region?: { x: number; y: number; w: number; h: number };
}) {
  const s = width / region.w;
  return (
    <div
      style={{
        width,
        height: region.h * s,
        overflow: "hidden",
        position: "relative",
        background: color.white,
        borderRadius: Math.max(10, width * 0.02),
        boxShadow: shadow.card,
      }}
    >
      <Img
        src={staticFile(file)}
        style={{ position: "absolute", left: -region.x * s, top: -region.y * s, width: A4.w * s, height: A4.h * s }}
      />
    </div>
  );
}
