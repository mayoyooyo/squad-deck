"use client";

import React from "react";

interface MouseParallaxLayerProps {
  children: React.ReactNode;
  depth?: number;
  invert?: boolean;
  className?: string;
}

export function MouseParallaxLayer({ children, className }: MouseParallaxLayerProps) {
  return <div className={className}>{children}</div>;
}
