import type { ReactNode } from "react";
import { useCurrentFrame } from "remotion";
import { alpha, color, unit } from "../brand";
import { useVideo } from "../context";
import { Laptop, Phone, ReportPage, Screen, type ShotId, type CameraKey, type Mark } from "../components/Devices";
import { Title } from "../components/Title";
import { leave, settle } from "../motion";
import { Window } from "./Window";

// Recorte da pág. 3 do relatório: o bloco "Insights priorizados" (o plano de ação), em pontos A4.
// O cabeçalho da página fica de fora.
const PLAN_REGION = { x: 34, y: 82, w: 330, h: 152 };

// Janela que corta o celular antes da zona proibida para texto (rodapé do Reels/TikTok)
function Clip({ top, bottom, children }: { top: number; bottom: number; children: ReactNode }) {
  const { layout } = useVideo();
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        width: layout.width,
        top,
        height: bottom - top,
        overflow: "hidden",
        WebkitMaskImage: "linear-gradient(to bottom, black calc(100% - 110px), transparent)",
        maskImage: "linear-gradient(to bottom, black calc(100% - 110px), transparent)",
      }}
    >
      {children}
    </div>
  );
}

// 37–50s · "O Diagnos Data mostra onde sua empresa está. Em menos de 10 minutos, você avalia
// 10 dimensões do DAMA-DMBOK e recebe seu índice de maturidade, o ponto mais frágil e um
// plano de ação." Telas reais do produto; a câmera aproxima e contorna o que a fala cita.
export function Product() {
  const frame = useCurrentFrame();
  const { tl, layout } = useVideo();
  const { cue, scenes } = tl;
  const vertical = layout.variant === "vertical";
  const { from, to } = scenes.product;

  const geo = vertical
    ? { laptopW: 880, laptopTop: 800, phoneW: 640, phoneTop: 560, clipBottom: layout.height - layout.safe.bottom }
    : { laptopW: 900, laptopTop: 500, phoneW: 560, phoneTop: 420, clipBottom: layout.height };
  const cx = layout.stage.x + layout.stage.width / 2;

  // Notebook: entra no início, sai quando o celular entra
  const laptopIn = settle(frame, from, unit.big);
  const laptopOut = leave(frame, cue.dimensoes - 6, 10);
  // Celular: entra em "10 dimensões", sai em "plano de ação"
  const phoneIn = settle(frame, cue.dimensoes - 6, unit.big);
  const phoneOut = leave(frame, cue.plano - 4, 10);
  const pagesIn = (i: number) => settle(frame, cue.plano - 2 + i * unit.groupStagger, unit.big);

  const phoneScreen: { shot: ShotId; camera: CameraKey[]; marks: Mark[] } =
    frame < cue.indice - 1
      ? {
          shot: "diagnostico-mobile-qualidade",
          // rolagem simulada: da pergunta até os 5 níveis
          camera: [
            { at: 0, zoom: 1.15, focus: { x: 195, y: 410 } },
            { at: cue.dmbok - 6, zoom: 1.15, focus: { x: 195, y: 590 } },
          ],
          marks: [{ at: cue.dimensoes + 8, box: "options+optionsLast", tone: "primary", pad: 10 }],
        }
      : frame < cue.fragil - 1
        ? {
            shot: "portal-mobile-index",
            camera: [{ at: 0, zoom: 1.4, focus: { x: 179, y: 285 } }],
            marks: [{ at: cue.indice + 4, box: "band", tone: "primary", pad: 12 }],
          }
        : {
            shot: "portal-mobile-bars",
            camera: [{ at: 0, zoom: 1.25, focus: { x: 195, y: 336 } }],
            marks: [{ at: cue.fragil + 4, box: "risk", tone: "red", pad: 10 }],
          };

  const titleNext = (c: number) => c - 1;
  const screenW = geo.phoneW - geo.phoneW * 0.07;

  return (
    <Window from={from} to={to}>
      {/* títulos: cada um entra na palavra falada e sai quando o próximo entra */}
      <Title
        lines={[[{ t: "Diagnos", color: color.primary }, "Data"]]}
        at={cue.diagnos}
        until={titleNext(cue.menos10)}
      />
      <Title lines={[["< 10 min"]]} at={cue.menos10} until={titleNext(cue.dimensoes)} />
      <Title lines={[["10 dimensões"]]} at={cue.dimensoes} until={titleNext(cue.indice)} />
      <Title
        lines={[["DAMA-DMBOK2, referência mundial"]]}
        at={cue.dmbok}
        until={titleNext(cue.indice)}
        y={layout.text.y + layout.text.size * 1.18}
        size={layout.text.small}
        family="body"
        weight={500}
        colorDefault={color.ink}
      />
      <Title lines={[["Índice de", { t: "maturidade", color: color.primary }]]} at={cue.indice} until={titleNext(cue.fragil)} />
      <Title lines={[["Ponto mais", { t: "frágil", color: color.red }]]} at={cue.fragil} until={titleNext(cue.plano)} />
      <Title lines={[["Plano de ação"]]} at={cue.plano} />

      {/* notebook com a landing real */}
      {laptopOut < 1 && (
        <div
          style={{
            position: "absolute",
            left: cx - geo.laptopW / 2 - laptopOut * 240,
            top: geo.laptopTop + (1 - laptopIn) * 120,
            opacity: laptopIn * (1 - laptopOut),
          }}
        >
          <Laptop width={geo.laptopW}>
            <Screen
              shot="landing-desktop"
              width={geo.laptopW - geo.laptopW * 0.14 - geo.laptopW * 0.05}
              camera={[
                { at: 0, zoom: 1 },
                { at: cue.diagnos + 4, zoom: 1.7, focus: { x: 470, y: 230 } },
                { at: cue.menos10 - 2, zoom: 2.8, focus: { x: 330, y: 470 } },
              ]}
              marks={[{ at: cue.menos10 + 6, box: "tenMinutes", tone: "primary", pad: 8 }]}
            />
          </Laptop>
        </div>
      )}

      {/* celular com o questionário e o portal reais */}
      {frame >= cue.dimensoes - 6 && phoneOut < 1 && (
        <Clip top={geo.phoneTop - 40} bottom={geo.clipBottom}>
          <div
            style={{
              position: "absolute",
              left: cx - geo.phoneW / 2,
              top: 40 + (1 - phoneIn) * 700 + phoneOut * 500,
            }}
          >
            <Phone width={geo.phoneW}>
              <Screen
                key={phoneScreen.shot}
                shot={phoneScreen.shot}
                width={screenW}
                camera={phoneScreen.camera}
                marks={phoneScreen.marks}
                anchorY={0.31}
              />
            </Phone>
          </div>
        </Clip>
      )}

      {/* páginas do relatório PDF se abrindo */}
      {frame >= cue.plano - 2 && (
        <>
          {[
            { file: "screens/report-p1.png", x: vertical ? 100 : 130, y: vertical ? 600 : 420, rot: -7 },
            { file: "screens/report-p2.png", x: vertical ? 470 : 530, y: vertical ? 580 : 400, rot: 6 },
          ].map((p, i) => {
            const t = pagesIn(i);
            const w = vertical ? 440 : 420;
            return (
              <div
                key={p.file}
                style={{
                  position: "absolute",
                  left: p.x,
                  top: p.y + (1 - t) * 260,
                  opacity: t,
                  transform: `rotate(${p.rot * t}deg)`,
                }}
              >
                <ReportPage file={p.file} width={w} />
              </div>
            );
          })}
          {(() => {
            const t = pagesIn(2);
            const w = vertical ? 860 : 920;
            const ring = settle(frame, cue.plano + 10, unit.enter);
            return (
              <div
                style={{
                  position: "absolute",
                  left: cx - w / 2,
                  top: (vertical ? 1010 : 860) + (1 - t) * 200,
                  opacity: t,
                  borderRadius: 22,
                  boxShadow: `0 0 0 ${6 * ring}px ${color.primary}, 0 30px 70px ${alpha(color.institutional, 0.22)}`,
                }}
              >
                {/* a linha segue além do quadro: a borda direita esmaece como um enquadramento de câmera */}
                <div
                  style={{
                    WebkitMaskImage: "linear-gradient(to right, black 88%, transparent)",
                    maskImage: "linear-gradient(to right, black 88%, transparent)",
                  }}
                >
                  <ReportPage file="screens/report-p3.png" width={w} region={PLAN_REGION} />
                </div>
              </div>
            );
          })()}
        </>
      )}
    </Window>
  );
}
