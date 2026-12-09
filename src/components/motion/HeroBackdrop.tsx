"use client";

import { useEffect, useRef } from "react";
import { hash, smoothstep } from "@/lib/motion/noise";

const CELL = 46;
const GLYPH_SIZE = 12;
const GLYPHS = "0123456789%+";
// Pixels por segundo que o campo de dados escorre para a direita
const DRIFT = 7;
// Largura (px) da faixa em que os dados viram barras
const BAND = 240;
// Tempo de uma varredura completa da faixa, em segundos
const SWEEP = 18;
const STILL_TIME = 7;
const MAX_ALPHA = 0.14;

// Fundo do hero: campo tênue de algarismos que escorre devagar; uma faixa diagonal o atravessa
// e, por onde passa, os dados se alinham em barras curtas (dados viram voz, como na Rhema).
export function HeroBackdrop({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let color = "#4A2C7D";
    let fontFamily = "sans-serif";
    let raf = 0;
    let visible = true;
    const start = performance.now();

    const readStyles = () => {
      const styles = getComputedStyle(canvas);
      color = styles.getPropertyValue("--voice-core").trim() || color;
      fontFamily = styles.fontFamily || fontFamily;
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = color;
      ctx.font = `500 ${GLYPH_SIZE}px ${fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const flow = (time * DRIFT) / CELL;
      const firstColumn = Math.floor(flow);
      const shift = (flow - firstColumn) * CELL;
      const columns = Math.ceil(width / CELL) + 2;
      const rows = Math.ceil(height / CELL) + 1;
      const span = width + height / 2 + BAND * 2;
      const band = ((time / SWEEP) % 1) * span - BAND;

      for (let c = -1; c < columns; c++) {
        const seedColumn = c - firstColumn;
        const x = c * CELL + shift;
        for (let r = 0; r < rows; r++) {
          const h = hash(seedColumn * 7.31 + r * 13.7);
          if (h < 0.42) continue;

          const y = r * CELL + CELL / 2 + Math.sin(time * 0.5 + h * 12) * 3;
          const distance = (x + y / 2 - band) / BAND;
          const voice = smoothstep(0.15, 0.85, Math.exp(-distance * distance * 2.2));
          const base = Math.min(MAX_ALPHA, 0.07 + 0.07 * h);

          if (voice < 0.98) {
            const glyph = GLYPHS[Math.floor(hash(seedColumn * 3.3 + r) * 40 + time * (0.15 + h * 0.3)) % GLYPHS.length];
            ctx.globalAlpha = base * (1 - voice);
            ctx.fillText(glyph, x, y);
          }

          if (voice > 0.02) {
            const barHeight = 6 + voice * 26 * (0.35 + 0.65 * hash(seedColumn * 5.1 + r * 2.9));
            ctx.globalAlpha = Math.min(MAX_ALPHA, base + 0.02) * voice;
            ctx.beginPath();
            ctx.roundRect(x - 2, y - barHeight / 2, 4, barHeight, 2);
            ctx.fill();
          }
        }
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      draw((now - start) / 1000);
      raf = requestAnimationFrame(loop);
    };

    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    const sync = () => {
      stop();
      if (reduceMotion.matches) draw(STILL_TIME);
      else if (visible && !document.hidden) raf = requestAnimationFrame(loop);
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      readStyles();
      if (!raf) draw(STILL_TIME);
    };

    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    resizeObserver?.observe(canvas);

    const viewObserver =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            sync();
          });
    viewObserver?.observe(canvas);

    document.addEventListener("visibilitychange", sync);
    reduceMotion.addEventListener("change", sync);
    document.fonts?.ready.then(readStyles);
    resize();
    sync();

    return () => {
      stop();
      resizeObserver?.disconnect();
      viewObserver?.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduceMotion.removeEventListener("change", sync);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
