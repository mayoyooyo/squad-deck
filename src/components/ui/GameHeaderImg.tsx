"use client";

import React, { useEffect, useState } from "react";
import { Gamepad2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface GameHeaderImgProps {
  src?: string | null;
  alt: string;
  className?: string;
  priority?: boolean;
}

export function GameHeaderImg({
  src,
  alt,
  className,
  priority = false,
}: GameHeaderImgProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn(
          "flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 via-indigo-950 to-slate-900 text-slate-400",
          className
        )}
      >
        <div className="flex flex-col items-center gap-1.5 px-4 text-center">
          <Gamepad2 className="h-6 w-6 opacity-60" />
          <span className="line-clamp-1 font-display text-xs font-semibold text-slate-300/80">
            {alt}
          </span>
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      onError={() => setFailed(true)}
      className={cn("h-full w-full object-cover", className)}
    />
  );
}
