"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, type HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/utils";

interface FlowSlideProps extends HTMLMotionProps<"div"> {
  direction?: 1 | -1;
}

export function FlowSlide({
  direction = 1,
  className,
  children,
  ...props
}: FlowSlideProps) {
  return (
    <motion.div
      initial={{ opacity: 0, x: direction * 28 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: direction * -28 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  );
}

interface SpringModalProps extends HTMLMotionProps<"div"> {
  onBackdropClick?: () => void;
}

export function SpringModal({
  onBackdropClick,
  className,
  children,
  ...props
}: SpringModalProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const content = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: "easeOut" }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onBackdropClick?.();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
        className={cn(className)}
        {...props}
      >
        {children}
      </motion.div>
    </motion.div>
  );

  if (!mounted || typeof document === "undefined") return null;
  return createPortal(content, document.body);
}

export function PressCard({
  className,
  children,
  ...props
}: HTMLMotionProps<"div">) {
  return (
    <motion.div
      whileTap={{ scale: 0.99 }}
      transition={{ duration: 0.14, ease: "easeOut" }}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  );
}

interface FadeInProps extends HTMLMotionProps<"div"> {
  delay?: number;
}

export function FadeIn({
  delay = 0,
  className,
  children,
  ...props
}: FadeInProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay, ease: "easeOut" }}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  );
}
