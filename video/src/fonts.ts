import { continueRender, delayRender, staticFile } from "remotion";
import { font } from "./brand";

// Fontes locais (as mesmas do app em public/fonts), carregadas antes do primeiro quadro
const FACES: { family: string; file: string; weight: string }[] = [
  { family: font.display, file: "fonts/Poppins-SemiBold.ttf", weight: "600" },
  { family: font.body, file: "fonts/Inter-Regular.ttf", weight: "400" },
  { family: font.body, file: "fonts/Inter-Medium.ttf", weight: "500" },
  { family: font.body, file: "fonts/Inter-SemiBold.ttf", weight: "600" },
];

let loaded = false;

export function loadFonts() {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const handle = delayRender("fontes da marca");
  Promise.all(
    FACES.map((f) => {
      const face = new FontFace(f.family, `url(${staticFile(f.file)})`, { weight: f.weight });
      document.fonts.add(face);
      return face.load();
    }),
  )
    .then(() => continueRender(handle))
    .catch((err) => {
      console.error(err);
      continueRender(handle);
    });
}
