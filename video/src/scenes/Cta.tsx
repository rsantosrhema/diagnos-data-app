import { useCurrentFrame } from "remotion";
import { color, font, unit } from "../brand";
import { useVideo } from "../context";
import { Phone, Screen } from "../components/Devices";
import { House } from "../components/House";
import { Title } from "../components/Title";
import { leave, settle } from "../motion";
import { Window } from "./Window";

// 50–56s · "Antes de construir a IA pelo telhado, descubra em que andar você está.
// Faça o diagnóstico, sem custo. Link na bio / no primeiro comentário."
// A casa se monta na ordem certa (fundação, andares, telhado com a IA); depois a landing real
// no celular com o botão de diagnóstico em destaque.
export function Cta() {
  const frame = useCurrentFrame();
  const { tl, layout, props } = useVideo();
  const { cue, scenes } = tl;
  const { stage } = layout;
  const vertical = layout.variant === "vertical";
  const cx = stage.x + stage.width / 2;
  const houseW = vertical ? 600 : 560;
  const floorsAt = [0, 1, 2, 3, 4].map((i) => cue.antes + unit.micro + i * unit.groupStagger);
  const houseOut = leave(frame, cue.faca - 4, 10);
  const phoneIn = settle(frame, cue.faca - 4, unit.big);
  const linkIn = settle(frame, cue.link, unit.enter);
  const ctaSize = vertical ? 80 : 72;
  const phoneW = vertical ? 620 : 520;
  const phoneTop = vertical ? 700 : 480;
  const clipBottom = vertical ? layout.height - layout.safe.bottom : layout.height;

  return (
    <Window from={scenes.cta.from} to={scenes.cta.to}>
      <Title lines={[["Em que", { t: "andar", color: color.primary }, "você está?"]]} at={cue.andar} until={cue.faca - 1} />
      <Title lines={[[props.cta.title]]} at={cue.faca - 1} size={ctaSize} />
      {/* link da plataforma */}
      <div
        style={{
          position: "absolute",
          left: layout.text.x,
          top: layout.text.y + ctaSize * 1.08 * 2 + 28,
          opacity: linkIn,
          transform: `translateY(${(1 - linkIn) * 20}px)`,
          padding: "10px 26px",
          borderRadius: 999,
          border: `4px solid ${color.primary}`,
          fontFamily: font.body,
          fontWeight: 600,
          fontSize: layout.text.small,
          color: color.primary,
        }}
      >
        {props.cta.link}
      </div>

      {houseOut < 1 && (
        <div
          style={{
            position: "absolute",
            left: cx - houseW / 2,
            top: stage.y + (vertical ? 0 : -10) - houseOut * 300,
            opacity: 1 - houseOut,
          }}
        >
          <House
            width={houseW}
            foundationAt={cue.antes}
            floorsAt={floorsAt}
            roofAt={cue.telhado - 4}
            scanAt={cue.andar + 6}
            labelSize={vertical ? 46 : 42}
          />
        </div>
      )}

      {frame >= cue.faca - 4 && (
        <div
          style={{
            position: "absolute",
            left: 0,
            width: layout.width,
            top: phoneTop,
            height: clipBottom - phoneTop,
            overflow: "hidden",
            WebkitMaskImage: "linear-gradient(to bottom, black calc(100% - 110px), transparent)",
            maskImage: "linear-gradient(to bottom, black calc(100% - 110px), transparent)",
          }}
        >
          <div style={{ position: "absolute", left: cx - phoneW / 2, top: 20 + (1 - phoneIn) * 700 }}>
            <Phone width={phoneW}>
              <Screen
                shot="landing-mobile-cta"
                width={phoneW * 0.93}
                camera={[{ at: 0, zoom: 1.12, focus: "cta+noCost" }]}
                anchorY={0.33}
                marks={[
                  { at: cue.faca + 8, box: "cta", tone: "primary", pad: 12 },
                  { at: cue.link - 10, box: "noCost", tone: "teal", pad: 8 },
                ]}
              />
            </Phone>
          </div>
        </div>
      )}
    </Window>
  );
}
