import { createContext, useContext, type ReactNode } from "react";
import type { Layout } from "./layout";
import type { Timeline } from "./timeline";
import type { VideoProps } from "./schema";

type VideoContext = { layout: Layout; tl: Timeline; props: VideoProps };

const Ctx = createContext<VideoContext | null>(null);

export function VideoProvider({ value, children }: { value: VideoContext; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useVideo() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useVideo fora do VideoProvider");
  return ctx;
}
