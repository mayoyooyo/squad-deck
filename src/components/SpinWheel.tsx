"use client";

import React, { useRef, useState } from "react";
import gsap from "gsap";
import { Sparkles } from "lucide-react";

export interface WheelGame {
  appid: number;
  name: string;
  headerImage?: string | null;
  remotePlayTogether?: boolean;
}

interface SpinWheelProps {
  games: WheelGame[];
  onWinner: (game: WheelGame) => void;
}

const SLICE_COLORS = [
  "#6366f1",
  "#10b981",
  "#0ea5e9",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#14b8a6",
  "#f97316",
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function slicePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export function SpinWheel({ games, onWinner }: SpinWheelProps) {
  const wheelRef = useRef<SVGSVGElement | null>(null);
  const pointerRef = useRef<HTMLDivElement | null>(null);
  const rotationRef = useRef(0);
  const lastSliceRef = useRef(-1);
  const [spinning, setSpinning] = useState(false);

  const count = games.length;
  const sliceAngle = count > 0 ? 360 / count : 360;

  const handleSpin = () => {
    if (spinning || count < 2 || !wheelRef.current) return;
    setSpinning(true);

    const winnerIdx = Math.floor(Math.random() * count);
    const centerOfSlice = winnerIdx * sliceAngle + sliceAngle / 2;
    const extraSpins = (5 + Math.floor(Math.random() * 3)) * 360;
    const currentMod = ((rotationRef.current % 360) + 360) % 360;
    const desiredMod = (360 - centerOfSlice) % 360;
    const delta = (desiredMod - currentMod + 360) % 360;
    const nextRotation = rotationRef.current + extraSpins + delta;
    lastSliceRef.current = Math.floor(rotationRef.current / sliceAngle);

    gsap.to(wheelRef.current, {
      rotation: nextRotation,
      duration: 4.4,
      ease: "expo.out",
      transformOrigin: "50% 50%",
      onUpdate: () => {
        if (!pointerRef.current || !wheelRef.current) return;
        const rot = Number(gsap.getProperty(wheelRef.current, "rotation")) || 0;
        const sliceIdx = Math.floor(rot / sliceAngle);
        if (sliceIdx !== lastSliceRef.current) {
          lastSliceRef.current = sliceIdx;
          gsap.fromTo(
            pointerRef.current,
            { rotate: -8 },
            { rotate: 0, duration: 0.12, overwrite: true }
          );
        }
      },
      onComplete: () => {
        rotationRef.current = nextRotation;
        setSpinning(false);
        onWinner(games[winnerIdx]);
      },
    });
  };

  if (count < 2) {
    return (
      <div className="flex h-72 flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 text-center dark:border-slate-700">
        <p className="font-display text-base font-semibold text-slate-700 dark:text-slate-200">
          Shortlist at least 2 games to spin the wheel
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex items-center justify-center">
        {/* Top Pointer */}
        <div
          ref={pointerRef}
          className="absolute -top-3 z-20 flex flex-col items-center drop-shadow-md"
        >
          <div className="h-0 w-0 border-r-[12px] border-l-[12px] border-t-[20px] border-r-transparent border-l-transparent border-t-amber-400" />
        </div>

        {/* SVG Wheel */}
        <svg
          ref={wheelRef}
          viewBox="0 0 360 360"
          className="h-72 w-72 drop-shadow-xl sm:h-88 sm:w-88"
        >
          <circle
            cx="180"
            cy="180"
            r="174"
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="6"
          />
          {games.map((g, i) => {
            const start = i * sliceAngle;
            const end = start + sliceAngle;
            const mid = start + sliceAngle / 2;
            const labelPos = polarToCartesian(180, 180, 112, mid);
            const shortName =
              g.name.length > 16 ? `${g.name.slice(0, 15)}…` : g.name;

            return (
              <g key={g.appid}>
                <path
                  d={slicePath(180, 180, 170, start, end)}
                  fill={SLICE_COLORS[i % SLICE_COLORS.length]}
                  stroke="rgba(15,23,42,0.35)"
                  strokeWidth="2"
                />
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  fill="#ffffff"
                  fontSize="11"
                  fontWeight="700"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  transform={`rotate(${mid - 90}, ${labelPos.x}, ${labelPos.y})`}
                >
                  {shortName}
                </text>
              </g>
            );
          })}
          {/* Hub */}
          <circle
            cx="180"
            cy="180"
            r="26"
            fill="#0f172a"
            stroke="#e2e8f0"
            strokeWidth="3"
          />
        </svg>
      </div>

      <button
        type="button"
        disabled={spinning}
        onClick={handleSpin}
        className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-emerald-500 px-7 py-3 font-display text-base font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:scale-[1.02] disabled:opacity-60"
      >
        <Sparkles className="h-5 w-5" />
        <span>{spinning ? "Spinning..." : "Spin Tonight's Wheel"}</span>
      </button>
    </div>
  );
}
