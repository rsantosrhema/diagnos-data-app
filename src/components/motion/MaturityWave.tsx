"use client";

import { useEffect, useRef } from "react";
import { hash, smoothstep } from "@/lib/motion/noise";

const CYCLE = 9;
// Quadro usado com movimento reduzido: barras no nível, faixa e maior risco visíveis
const STILL_TIME = 6.6;
const GLYPHS = "0123456789%+";
const POINTER_RADIUS = 110;
const BAR_OFFSETS = [-9, 0, 9] as const;
const BAR_SHAPE = [0.7, 1, 0.82] as const;
const BAR_WIDTH = 6;
const GRADIENT_TOP = "#9682BD";
const GRADIENT_BASE = "#3B1F6B";

export type MaturityWaveDimension = { id: string; nome: string };

type MaturityWaveProps = {
  dimensions: MaturityWaveDimension[];
  levels: number[];
  band: string;
  className?: string;
};

// Rótulo curto da dimensão: o trecho antes de " e ", "," ou "("; se ainda for longo, a primeira palavra
export function shortDimensionLabel(nome: string): string {
  const head = nome.split(/ e |,| \(/)[0].trim();
  return head.length <= 14 ? head : head.split(" ")[0];
}

// Dados que viram diagnóstico: algarismos soltos em 10 colunas se organizam e sobem como barras
// de voz até o nível de maturidade de cada dimensão; no fim, a faixa e o maior risco aparecem.
export function MaturityWave({ dimensions, levels, band, className }: MaturityWaveProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dataRef = useRef({ dimensions, levels, band });
  dataRef.current = { dimensions, levels, band };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(pointer: fine)");
    let width = 0;
    let height = 0;
    let compact = false;
    let inkColor = "#333333";
    let accentColor = "#0F766E";
    let bodyFont = "sans-serif";
    let displayFont = "sans-serif";
    let raf = 0;
    let visible = true;
    const pointer = { x: 0, targetX: 0, presence: 0, targetPresence: 0 };
    const start = performance.now();

    const readStyles = () => {
      const styles = getComputedStyle(canvas);
      inkColor = styles.getPropertyValue("--ink").trim() || inkColor;
      accentColor = styles.getPropertyValue("--accent").trim() || accentColor;
      bodyFont = styles.fontFamily || bodyFont;
      displayFont = styles.getPropertyValue("--font-poppins").trim() || bodyFont;
    };

    const draw = (time: number) => {
      const { dimensions: dims, levels: lv, band: bandLabel } = dataRef.current;
      const count = dims.length;
      ctx.clearRect(0, 0, width, height);
      if (count === 0 || width === 0) return;

      const t = time % CYCLE;
      const padLeft = 22;
      const padRight = 4;
      const top = 46;
      const bottom = compact ? 6 : 34;
      const plotHeight = Math.max(40, height - top - bottom);
      const base = top + plotHeight;
      const colWidth = (width - padLeft - padRight) / count;
      const levelY = (level: number) => base - (plotHeight * level) / 5;
      const outro = 1 - smoothstep(7.9, 8.8, t);
      const reveal = smoothstep(4.6, 5.4, t) * (1 - smoothstep(7.8, 8.3, t));
      const gather = smoothstep(1.1, 2.6, t) * outro;

      // Régua discreta dos níveis 1–5
      ctx.fillStyle = inkColor;
      ctx.font = `500 10px ${bodyFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let level = 1; level <= 5; level++) {
        const y = levelY(level);
        ctx.globalAlpha = 0.08;
        ctx.fillRect(padLeft, y, width - padLeft - padRight, 1);
        ctx.globalAlpha = 0.4;
        ctx.fillText(String(level), padLeft / 2 - 2, y);
      }

      let lowest = 0;
      for (let i = 1; i < count; i++) if ((lv[i] ?? 0) < (lv[lowest] ?? 0)) lowest = i;

      const gradient = ctx.createLinearGradient(0, top, 0, base);
      gradient.addColorStop(0, GRADIENT_TOP);
      gradient.addColorStop(1, GRADIENT_BASE);

      const labelSize = 10;

      const digitsPerColumn = compact ? 3 : 6;
      for (let i = 0; i < count; i++) {
        const cx = padLeft + colWidth * (i + 0.5);
        const rise = smoothstep(2.4 + i * 0.11, 4.1 + i * 0.11, t) * outro;
        const boost = pointer.presence * Math.exp(-(((cx - pointer.x) / POINTER_RADIUS) ** 2));

        // Algarismos: soltos no começo, convergem para a base da coluna e somem quando a barra sobe
        ctx.fillStyle = GRADIENT_BASE;
        ctx.font = `600 12px ${bodyFont}`;
        for (let k = 0; k < digitsPerColumn; k++) {
          const h = hash(i * 17.3 + k * 3.1);
          const alpha = 0.55 * (1 - rise) * (0.4 + 0.6 * h);
          if (alpha < 0.02) continue;
          const dx = (hash(i * 5.7 + k) - 0.5) * colWidth * 1.15;
          const fall = (hash(i * 2.3 + k * 7.7) * plotHeight + time * 10 * (0.5 + h)) % plotHeight;
          const x = cx + dx * (1 - gather);
          const y = top + fall + (base - 6 - k * 9 - (top + fall)) * gather;
          const glyph = GLYPHS[Math.floor(hash(i * 3.3 + k) * 40 + time * (0.4 + h)) % GLYPHS.length];
          ctx.globalAlpha = alpha;
          ctx.fillText(glyph, x, y);
        }

        // Barras de voz até o nível da dimensão
        if (rise > 0.01) {
          const target = (plotHeight * Math.min(5, Math.max(1, lv[i] ?? 1))) / 5;
          ctx.fillStyle = gradient;
          const bars = compact ? 1 : BAR_OFFSETS.length;
          for (let b = 0; b < bars; b++) {
            const offset = compact ? 0 : BAR_OFFSETS[b];
            const shape = compact ? 1 : BAR_SHAPE[b];
            // A barra central marca o nível exato; as laterais "falam" em volta dela
            const center = compact || b === 1;
            const speech = center
              ? 1 + 0.025 * Math.sin(time * 2.2 + i * 0.9)
              : 0.9 + 0.08 * Math.sin(time * 3.1 + i * 0.9 + b * 1.7);
            const barHeight = Math.max(4, target * rise * shape * speech + boost * plotHeight * 0.08);
            ctx.globalAlpha = Math.min(1, rise * 1.6);
            ctx.beginPath();
            ctx.roundRect(cx + offset - BAR_WIDTH / 2, base - barHeight, BAR_WIDTH, barHeight, BAR_WIDTH / 2);
            ctx.fill();
          }
        }

        if (i === lowest && reveal > 0.01) {
          const target = (plotHeight * Math.min(5, Math.max(1, lv[i] ?? 1))) / 5;
          ctx.globalAlpha = reveal;
          ctx.fillStyle = accentColor;
          if (compact) {
            // Coluna estreita: um ponto no lugar do texto, para não invadir as vizinhas
            ctx.beginPath();
            ctx.arc(cx, base - target - 10, 3, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.font = `600 10px ${bodyFont}`;
            ctx.fillText("maior risco", cx, base - target - 12);
          }
        }

        if (!compact) {
          ctx.globalAlpha = 0.6;
          ctx.fillStyle = inkColor;
          ctx.font = `500 ${labelSize}px ${bodyFont}`;
          const label = shortDimensionLabel(dims[i].nome);
          const words = label.split(" ");
          // Rótulo que não cabe na coluna quebra em duas linhas, sem encolher a fonte
          if (words.length > 1 && ctx.measureText(label).width > colWidth - 4) {
            ctx.fillText(words[0], cx, base + 13);
            ctx.fillText(words.slice(1).join(" "), cx, base + 25);
          } else {
            ctx.fillText(label, cx, base + 13);
          }
        }
      }

      // Faixa de maturidade do exemplo, no degradê da onda
      if (reveal > 0.01) {
        ctx.textAlign = "left";
        ctx.globalAlpha = reveal * 0.6;
        ctx.fillStyle = inkColor;
        ctx.font = `500 11px ${bodyFont}`;
        ctx.fillText("Faixa de maturidade", padLeft, 10);
        const bandGradient = ctx.createLinearGradient(0, 18, 0, 40);
        bandGradient.addColorStop(0, GRADIENT_TOP);
        bandGradient.addColorStop(1, GRADIENT_BASE);
        ctx.globalAlpha = reveal;
        ctx.fillStyle = bandGradient;
        ctx.font = `600 21px ${displayFont}`;
        ctx.fillText(bandLabel, padLeft, 30);
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      pointer.x += (pointer.targetX - pointer.x) * 0.14;
      pointer.presence += (pointer.targetPresence - pointer.presence) * 0.08;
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
      compact = window.innerWidth < 768;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      readStyles();
      if (!raf) draw(STILL_TIME);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!finePointer.matches || event.pointerType === "touch") return;
      const rect = canvas.getBoundingClientRect();
      const inside = event.clientY >= rect.top && event.clientY <= rect.bottom;
      pointer.targetPresence = inside ? 1 : 0;
      pointer.targetX = event.clientX - rect.left;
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

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", sync);
    reduceMotion.addEventListener("change", sync);
    document.fonts?.ready.then(readStyles);
    resize();
    sync();

    return () => {
      stop();
      resizeObserver?.disconnect();
      viewObserver?.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", sync);
      reduceMotion.removeEventListener("change", sync);
    };
  }, []);

  return (
    <div className={`relative ${className ?? ""}`}>
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <p className="sr-only">Animação: dados de 10 dimensões se organizam em níveis de maturidade</p>
    </div>
  );
}
