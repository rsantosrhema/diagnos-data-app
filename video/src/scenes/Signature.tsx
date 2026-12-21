import { Img, staticFile, useCurrentFrame } from "remotion";
import { color, font, tracking, unit } from "../brand";
import { useVideo } from "../context";
import { settle } from "../motion";
import { Window } from "./Window";

// Proporção do logo principal (public/logo-light.svg, viewBox 83.16 × 23.97)
const LOGO_RATIO = 23.97 / 83.16;
// Palavras do lema em roxo, como no "logo com lema" do manual da marca
const ACCENT = new Set(["falam,", "prosperam"]);

// 56–60s · "Rhema Data. Onde os dados falam, as decisões prosperam."
// O logo entra em "Rhema Data"; o lema é escrito palavra por palavra no tempo da fala e segura até o fim.
export function Signature() {
  const frame = useCurrentFrame();
  const { tl, layout } = useVideo();
  const { cue, scenes, lema } = tl;
  const vertical = layout.variant === "vertical";

  // Tamanho do logo: 70% da largura útil; área de proteção = altura do logo em volta
  const logoW = vertical ? 700 : 680;
  const logoH = logoW * LOGO_RATIO;
  const logoTop = vertical ? 700 : 470;
  const logoIn = settle(frame, cue.rhema, unit.big);
  const lemaTop = logoTop + logoH + logoH * 0.9;
  const lemaSize = vertical ? 66 : 60;

  // Duas linhas, como no manual: "Onde os dados falam," / "as decisões prosperam"
  const lines = [lema.slice(0, 4), lema.slice(4)];

  return (
    <Window from={scenes.signature.from} to={scenes.signature.to}>
      <div
        style={{
          position: "absolute",
          left: layout.width / 2 - logoW / 2,
          top: logoTop,
          width: logoW,
          height: logoH,
          opacity: logoIn,
          transform: `scale(${0.96 + 0.04 * logoIn})`,
        }}
      >
        <Img src={staticFile("brand/logo-light.svg")} style={{ width: logoW, height: logoH }} />
      </div>
      <div
        style={{
          position: "absolute",
          left: layout.width / 2 - logoW / 2,
          top: lemaTop,
          width: logoW + 60,
          fontFamily: font.display,
          fontWeight: 600,
          fontSize: lemaSize,
          letterSpacing: tracking,
          lineHeight: 1.1,
        }}
      >
        {lines.map((line, li) => (
          <div key={li}>
            {line.map((w, wi) => {
              // Escrita: a palavra se revela da esquerda para a direita a partir do quadro falado
              const t = settle(frame, w.frame, unit.micro + 2);
              return (
                <span
                  key={wi}
                  style={{
                    display: "inline-block",
                    marginRight: "0.24em",
                    color: ACCENT.has(w.text) ? color.primary : color.ink,
                    clipPath: `inset(-10% ${(1 - t) * 100}% -20% 0)`,
                    opacity: frame >= w.frame ? 1 : 0,
                  }}
                >
                  {w.text}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </Window>
  );
}
