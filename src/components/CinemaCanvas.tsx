import React, { useEffect, useRef } from "react";
import type { DemoReelTheme } from "../types/screening";
import { formatTimestamp } from "../utils/subtitles";

interface CinemaCanvasProps {
  readonly theme: DemoReelTheme;
  readonly title: string;
  readonly currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  readonly onTogglePlay: () => void;
}

function getChapterHeading(theme: DemoReelTheme, currentTime: number): string {
  if (theme === "kyoto") {
    if (currentTime < 22) return "ACT I · KAMO RIVER DUSK";
    if (currentTime < 44) return "ACT II · MEIGAZA REPERTORY";
    return "ACT III · SHARED SHADOWS";
  }
  if (currentTime < 30) return "REEL I · MIDNIGHT AT STATION 9";
  if (currentTime < 62) return "REEL II · THE OPTICAL TRACK";
  return "REEL III · SILVER HALIDE";
}

export const CinemaCanvas: React.FC<CinemaCanvasProps> = ({
  theme,
  title,
  currentTime,
  duration,
  paused,
  onTogglePlay,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const t = currentTime;
    const progress = duration > 0 ? Math.min(1, Math.max(0, t / duration)) : 0;

    // 1. Background sky / atmosphere
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (theme === "kyoto") {
      bgGrad.addColorStop(0, "#121528");
      bgGrad.addColorStop(0.5, "#2b2038");
      bgGrad.addColorStop(0.76, "#5d3444");
      bgGrad.addColorStop(1, "#121018");
    } else {
      bgGrad.addColorStop(0, "#050914");
      bgGrad.addColorStop(0.55, "#0d1b2e");
      bgGrad.addColorStop(0.82, "#13233a");
      bgGrad.addColorStop(1, "#07090d");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Projector beam glow from upper left
    const beamX = w * (0.2 + 0.6 * progress);
    const radial = ctx.createRadialGradient(beamX, h * 0.34, 10, beamX, h * 0.34, w * 0.45);
    if (theme === "kyoto") {
      radial.addColorStop(0, "rgba(255, 196, 128, 0.28)");
      radial.addColorStop(0.5, "rgba(245, 130, 92, 0.08)");
      radial.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else {
      radial.addColorStop(0, "rgba(56, 166, 255, 0.28)");
      radial.addColorStop(0.45, "rgba(33, 186, 69, 0.08)");
      radial.addColorStop(1, "rgba(0, 0, 0, 0)");
    }
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, w, h);

    // 3. Horizon silhouettes / parallax architecture
    const horizonY = Math.round(h * 0.68);
    ctx.fillStyle = theme === "kyoto" ? "#16121f" : "#080d17";
    ctx.fillRect(0, horizonY, w, h - horizonY);

    if (theme === "nocturne") {
      // Station arches and passing train glow
      ctx.strokeStyle = "rgba(120, 175, 235, 0.2)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const x = ((i * 190 - t * 24) % (w + 190) + (w + 190)) % (w + 190) - 95;
        ctx.beginPath();
        ctx.arc(x, horizonY, 76, Math.PI, 0);
        ctx.stroke();

        // Warm station lamp
        ctx.fillStyle = "rgba(255, 198, 92, 0.85)";
        ctx.beginPath();
        ctx.arc(x, horizonY - 62, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Red & green rail signal lights
      const pulse = 0.65 + 0.35 * Math.sin(t * 2.6);
      ctx.fillStyle = `rgba(235, 76, 86, ${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(w * 0.82, horizonY - 88, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(33, 186, 69, 0.75)";
      ctx.beginPath();
      ctx.arc(w * 0.82, horizonY - 68, 5, 0, Math.PI * 2);
      ctx.fill();

      // Rain streaks
      ctx.strokeStyle = "rgba(180, 215, 255, 0.18)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 42; i++) {
        const rx = ((i * 67 + t * 55) % w);
        const ry = ((i * 43 + t * 240) % (h - 90)) + 45;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 18);
        ctx.stroke();
      }
    } else {
      // Kyoto tiled roof ridges + glowing lanterns reflected on Kamo river
      ctx.fillStyle = "#191322";
      for (let i = 0; i < 7; i++) {
        const bx = i * 160 - 20;
        const bh = 42 + (i % 3) * 18;
        ctx.fillRect(bx, horizonY - bh, 128, bh);
        ctx.beginPath();
        ctx.moveTo(bx - 14, horizonY - bh);
        ctx.lineTo(bx + 64, horizonY - bh - 18);
        ctx.lineTo(bx + 142, horizonY - bh);
        ctx.closePath();
        ctx.fill();
      }

      // Lantern glow & river shimmer
      for (let i = 0; i < 5; i++) {
        const lx = 130 + i * 175 + Math.sin(t * 0.7 + i) * 6;
        const ly = horizonY - 22;
        ctx.fillStyle = "rgba(255, 190, 108, 0.9)";
        ctx.beginPath();
        ctx.arc(lx, ly, 6, 0, Math.PI * 2);
        ctx.fill();

        // Shimmer reflections on river below horizon
        ctx.fillStyle = "rgba(255, 180, 100, 0.25)";
        for (let r = 0; r < 5; r++) {
          const rw = 24 - r * 3 + Math.sin(t * 3 + r + i) * 4;
          ctx.fillRect(lx - rw / 2, horizonY + 14 + r * 12, rw, 3);
        }
      }
    }

    // 4. Floating cinema dust motes
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    for (let i = 0; i < 18; i++) {
      const mx = ((i * 97 + t * (12 + (i % 4) * 5)) % w);
      const my = 72 + ((i * 53 + Math.sin(t + i) * 18) % (h - 150));
      ctx.beginPath();
      ctx.arc(mx, my, 1.2 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Cinema 2.39:1 letterbox bars
    const barHeight = Math.round(h * 0.11);
    ctx.fillStyle = "#040507";
    ctx.fillRect(0, 0, w, barHeight);
    ctx.fillRect(0, h - barHeight, w, barHeight);

    // 6. Subtle projection header metadata inside upper letterbox
    ctx.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "rgba(230, 238, 250, 0.72)";
    ctx.textAlign = "left";
    ctx.fillText(
      `DEMO PROJECTION · ${getChapterHeading(theme, t)}`,
      24,
      Math.round(barHeight * 0.64),
    );

    ctx.textAlign = "right";
    const frameNumber = String(Math.floor(t * 24)).padStart(5, "0");
    ctx.fillText(
      `${formatTimestamp(t)} / ${formatTimestamp(duration)} · FR ${frameNumber}`,
      w - 24,
      Math.round(barHeight * 0.64),
    );

    // 7. Subtle center watermark title at start or while paused
    if (paused || t < 3.5) {
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(248, 250, 252, 0.9)";
      ctx.font = "700 28px Inter, system-ui, sans-serif";
      ctx.fillText(title, w / 2, h * 0.44);
      ctx.fillStyle = "rgba(180, 198, 224, 0.78)";
      ctx.font = "500 14px Inter, system-ui, sans-serif";
      ctx.fillText(
        paused
          ? "Click screen or press Play · Drop any local video file (.mp4 / .webm) to screen your own film"
          : "Offline Demo Screening · Synchronized Subtitles Active",
        w / 2,
        h * 0.51,
      );
    }
  }, [theme, title, currentTime, duration, paused]);

  return (
    <canvas
      ref={canvasRef}
      width={960}
      height={540}
      onClick={onTogglePlay}
      data-testid="demo-cinema-canvas"
      aria-label={`Cinema projection for ${title}`}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "contain",
        cursor: "pointer",
        display: "block",
      }}
    />
  );
};
