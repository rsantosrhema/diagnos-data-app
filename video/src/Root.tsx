import { Composition, Sequence } from "remotion";
import { FPS } from "./brand";
import { LAYOUTS } from "./layout";
import { Main, SCENES } from "./Main";
import { linkedinDefaults, verticalDefaults, videoSchema, type VideoProps } from "./schema";
import { makeTimeline, type SceneId } from "./timeline";

// Uma cena isolada: desloca o tempo para que a cena use os mesmos quadros absolutos do vídeo
function SceneOnly(props: VideoProps & { scene: SceneId; from: number }) {
  const { scene, from, ...rest } = props;
  return (
    <Sequence from={-from}>
      <Main {...rest} only={scene} />
    </Sequence>
  );
}

const FORMATS = [
  { id: "Diagnos60-Vertical", defaults: verticalDefaults },
  { id: "Diagnos60-LinkedIn", defaults: linkedinDefaults },
] as const;

export function RemotionRoot() {
  return (
    <>
      {FORMATS.map(({ id, defaults }) => {
        const layout = LAYOUTS[defaults.variant];
        const tl = makeTimeline(defaults.variant);
        return (
          <Composition
            key={id}
            id={id}
            component={Main}
            schema={videoSchema}
            defaultProps={defaults}
            durationInFrames={tl.durationInFrames}
            fps={FPS}
            width={layout.width}
            height={layout.height}
          />
        );
      })}
      {FORMATS.flatMap(({ defaults }) => {
        const layout = LAYOUTS[defaults.variant];
        const tl = makeTimeline(defaults.variant);
        const prefix = defaults.variant === "vertical" ? "Vertical" : "LinkedIn";
        return SCENES.map(({ id, name }) => {
          const { from, to } = tl.scenes[id];
          return (
            <Composition
              key={`${prefix}-${id}`}
              id={`${prefix}-${name}`}
              component={SceneOnly}
              defaultProps={{ ...defaults, scene: id, from }}
              durationInFrames={Math.max(1, to - from)}
              fps={FPS}
              width={layout.width}
              height={layout.height}
            />
          );
        });
      })}
    </>
  );
}
