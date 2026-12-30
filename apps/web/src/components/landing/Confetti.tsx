import React, { useEffect, useRef } from "react";

const COLOURS = ["#3d84ff", "#ffffff", "#ea4335", "#fbbc04", "#34a853"];

/** Paper falling across the whole screen for a few seconds. */
export const Confetti: React.FC = () => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ratio = Math.min(2, window.devicePixelRatio);
    const width = window.innerWidth;
    const height = window.innerHeight;
    element.width = width * ratio;
    element.height = height * ratio;
    context.scale(ratio, ratio);
    const pieces = Array.from({ length: 220 }, (_, index) => ({
      x: Math.random() * width,
      y: -20 - Math.random() * height,
      size: 7 + Math.random() * 9,
      fall: 150 + Math.random() * 220,
      sway: 20 + Math.random() * 50,
      turn: Math.random() * 6,
      colour: COLOURS[index % COLOURS.length],
    }));
    const started = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const seconds = (now - started) / 1000;
      context.clearRect(0, 0, width, height);
      for (const piece of pieces) {
        const y = piece.y + piece.fall * seconds;
        if (y > height + 20) continue;
        context.save();
        context.translate(piece.x + Math.sin(seconds * 2 + piece.turn) * piece.sway, y);
        context.rotate(piece.turn + seconds * 3);
        context.scale(1, Math.cos(seconds * 5 + piece.turn));
        context.fillStyle = piece.colour;
        context.fillRect(-piece.size / 2, -piece.size / 3, piece.size, piece.size / 1.5);
        context.restore();
      }
      if (seconds < 12) frame = requestAnimationFrame(draw);
      else context.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 h-full w-full"
    />
  );
};
