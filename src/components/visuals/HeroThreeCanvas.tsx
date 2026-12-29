"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { useTheme } from "@/components/ThemeProvider";
import { cn } from "@/lib/utils";

interface HeroThreeCanvasProps {
  className?: string;
}

/**
 * Interactive Three.js WebGL ambient constellation for the Squad Deck hero.
 * Features floating translucent polyhedra, orbital rings, and mouse-reactive parallax camera.
 * Pauses automatically when off-screen or tab is hidden, and skips on mobile / reduced motion.
 */
export function HeroThreeCanvas({ className }: HeroThreeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { theme } = useTheme();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReducedMotion || window.innerWidth < 768) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
    } catch {
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 380;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.set(0, 0, 11);

    const isDark = theme === "dark";
    const primaryColor = isDark ? 0x818cf8 : 0x4f46e5;
    const mintColor = isDark ? 0x34d399 : 0x059669;
    const amberColor = isDark ? 0xfbbf24 : 0xd97706;

    // Lighting
    const ambient = new THREE.AmbientLight(0xffffff, isDark ? 0.75 : 1.0);
    scene.add(ambient);

    const keyLight = new THREE.PointLight(primaryColor, 3.2, 30);
    keyLight.position.set(6, 5, 8);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(mintColor, 2.8, 30);
    rimLight.position.set(-7, -4, 6);
    scene.add(rimLight);

    const group = new THREE.Group();
    scene.add(group);

    // Hero geometric crystal cluster (single-pass material avoids transmission double render)
    const icoGeo = new THREE.IcosahedronGeometry(1.75, 0);
    const icoMat = new THREE.MeshStandardMaterial({
      color: primaryColor,
      roughness: 0.18,
      metalness: 0.35,
      transparent: true,
      opacity: isDark ? 0.28 : 0.22,
      flatShading: true,
    });
    const mainCrystal = new THREE.Mesh(icoGeo, icoMat);
    mainCrystal.position.set(3.6, 0.3, -0.5);
    group.add(mainCrystal);

    const wireGeo = new THREE.EdgesGeometry(icoGeo);
    const wireMat = new THREE.LineBasicMaterial({
      color: primaryColor,
      transparent: true,
      opacity: isDark ? 0.55 : 0.4,
    });
    const wireOverlay = new THREE.LineSegments(wireGeo, wireMat);
    mainCrystal.add(wireOverlay);

    // Secondary floating Remote-Play Mint octahedron
    const octGeo = new THREE.OctahedronGeometry(0.92, 0);
    const octMat = new THREE.MeshStandardMaterial({
      color: mintColor,
      wireframe: true,
      transparent: true,
      opacity: isDark ? 0.55 : 0.45,
    });
    const mintCrystal = new THREE.Mesh(octGeo, octMat);
    mintCrystal.position.set(-4.3, -0.8, -1.2);
    group.add(mintCrystal);

    // Accent amber orbital ring
    const ringGeo = new THREE.TorusGeometry(2.45, 0.025, 16, 80);
    const ringMat = new THREE.MeshBasicMaterial({
      color: amberColor,
      transparent: true,
      opacity: isDark ? 0.32 : 0.22,
    });
    const orbitalRing = new THREE.Mesh(ringGeo, ringMat);
    orbitalRing.position.set(3.6, 0.3, -0.5);
    orbitalRing.rotation.x = Math.PI * 0.36;
    orbitalRing.rotation.y = Math.PI * 0.18;
    group.add(orbitalRing);

    // Constellation particle field
    const particleCount = 96;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 20;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 9;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 8 - 2;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3)
    );
    const particleMat = new THREE.PointsMaterial({
      color: isDark ? 0xc7d2fe : 0x4338ca,
      size: 0.065,
      transparent: true,
      opacity: isDark ? 0.65 : 0.42,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    group.add(particles);

    const mouse = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 };
    const onMouseMove = (e: MouseEvent) => {
      mouse.targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.targetY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("mousemove", onMouseMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize, { passive: true });

    const clock = new THREE.Clock();
    let rafId = 0;
    let isVisible = true;
    let isTabActive = document.visibilityState === "visible";

    const renderFrame = () => {
      const t = clock.getElapsedTime();

      mouse.currentX += (mouse.targetX - mouse.currentX) * 0.045;
      mouse.currentY += (mouse.targetY - mouse.currentY) * 0.045;

      mainCrystal.rotation.x = t * 0.18 + mouse.currentY * 0.35;
      mainCrystal.rotation.y = t * 0.24 + mouse.currentX * 0.45;
      mainCrystal.position.y = 0.3 + Math.sin(t * 0.9) * 0.22;

      mintCrystal.rotation.x = -t * 0.25;
      mintCrystal.rotation.y = t * 0.32;
      mintCrystal.position.y = -0.8 + Math.cos(t * 1.1) * 0.26;

      orbitalRing.rotation.z = t * 0.22;
      particles.rotation.y = t * 0.025 + mouse.currentX * 0.08;
      particles.rotation.x = mouse.currentY * 0.05;

      camera.position.x = mouse.currentX * 0.55;
      camera.position.y = -mouse.currentY * 0.35;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (rafId !== 0 || !isVisible || !isTabActive) return;
      const loop = () => {
        if (!isVisible || !isTabActive) {
          rafId = 0;
          return;
        }
        renderFrame();
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    };

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries.some((entry) => entry.isIntersecting);
              if (isVisible) startLoop();
              else stopLoop();
            },
            { threshold: 0.05 }
          )
        : null;
    observer?.observe(container);

    const onVisibilityChange = () => {
      isTabActive = document.visibilityState === "visible";
      if (isTabActive) startLoop();
      else stopLoop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    renderFrame();
    startLoop();

    return () => {
      stopLoop();
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("resize", onResize);
      icoGeo.dispose();
      icoMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      octGeo.dispose();
      octMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [theme]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className
      )}
    />
  );
}
