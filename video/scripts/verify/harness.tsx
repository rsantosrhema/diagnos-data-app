// Monta o vídeo no @remotion/player para o verificador medir o DOM quadro a quadro.
import { createRef } from "react";
import { createRoot } from "react-dom/client";
import { Player, type PlayerRef } from "@remotion/player";
import { DURATION_FRAMES } from "../../src/brand";
import { Main } from "../../src/Main";
import { LAYOUTS } from "../../src/layout";
import { linkedinDefaults, verticalDefaults } from "../../src/schema";

const variant = new URLSearchParams(location.search).get("v") === "linkedin" ? "linkedin" : "vertical";
const layout = LAYOUTS[variant];
const props = { ...(variant === "vertical" ? verticalDefaults : linkedinDefaults), narration: false };
const ref = createRef<PlayerRef>();

declare global {
  interface Window {
    seek: (f: number) => Promise<void>;
    ready: boolean;
  }
}

window.seek = (f: number) =>
  new Promise((resolve) => {
    ref.current?.seekTo(f);
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

createRoot(document.getElementById("root")!).render(
  <Player
    ref={ref}
    component={Main}
    inputProps={props}
    durationInFrames={DURATION_FRAMES}
    fps={30}
    compositionWidth={layout.width}
    compositionHeight={layout.height}
    style={{ width: layout.width, height: layout.height }}
  />,
);
document.fonts.ready.then(() => setTimeout(() => (window.ready = true), 800));
