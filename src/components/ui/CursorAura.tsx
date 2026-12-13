'use client';

import React, { useEffect, useRef } from 'react';

export default function CursorAura() {
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = layerRef.current;
    if (!el || typeof window === 'undefined') return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.35;
    let currentX = targetX;
    let currentY = targetY;
    let active = false;

    const animate = () => {
      currentX += (targetX - currentX) * 0.18;
      currentY += (targetY - currentY) * 0.18;

      el.style.setProperty('--cursor-x', `${currentX.toFixed(1)}px`);
      el.style.setProperty('--cursor-y', `${currentY.toFixed(1)}px`);

      if (Math.abs(targetX - currentX) > 0.4 || Math.abs(targetY - currentY) > 0.4) {
        rafId = window.requestAnimationFrame(animate);
      } else {
        rafId = 0;
      }
    };

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      targetX = e.clientX;
      targetY = e.clientY;
      if (!active) {
        active = true;
        currentX = targetX;
        currentY = targetY;
        el.style.setProperty('--cursor-x', `${currentX.toFixed(1)}px`);
        el.style.setProperty('--cursor-y', `${currentY.toFixed(1)}px`);
        el.style.opacity = '1';
      }
      schedule();
    };

    const handlePointerLeave = () => {
      active = false;
      el.style.opacity = '0';
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    window.addEventListener('blur', handlePointerLeave);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Flowing liquid aurora wave ribbons */}
      <svg
        viewBox="0 0 2880 360"
        preserveAspectRatio="none"
        className="aurora-wave-1 absolute top-[6%] left-0 h-[42vh] w-[200%] blur-2xl motion-reduce:animate-none"
      >
        <defs>
          <linearGradient id="waveGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.48" />
            <stop offset="30%" stopColor="#3B82F6" stopOpacity="0.42" />
            <stop offset="65%" stopColor="#8B5CF6" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.48" />
          </linearGradient>
        </defs>
        <path
          fill="url(#waveGrad1)"
          d="M0 170 C 360 40, 360 40, 720 170 C 1080 300, 1080 300, 1440 170 C 1800 40, 1800 40, 2160 170 C 2520 300, 2520 300, 2880 170 L 2880 360 L 0 360 Z"
        />
      </svg>

      <svg
        viewBox="0 0 2880 360"
        preserveAspectRatio="none"
        className="aurora-wave-2 absolute top-[34%] left-0 h-[46vh] w-[200%] blur-2xl motion-reduce:animate-none"
      >
        <defs>
          <linearGradient id="waveGrad2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#6366F1" stopOpacity="0.42" />
            <stop offset="35%" stopColor="#A855F7" stopOpacity="0.38" />
            <stop offset="70%" stopColor="#EC4899" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#6366F1" stopOpacity="0.42" />
          </linearGradient>
        </defs>
        <path
          fill="url(#waveGrad2)"
          d="M0 180 C 360 310, 360 310, 720 180 C 1080 50, 1080 50, 1440 180 C 1800 310, 1800 310, 2160 180 C 2520 50, 2520 50, 2880 180 L 2880 360 L 0 360 Z"
        />
      </svg>

      <svg
        viewBox="0 0 2880 320"
        preserveAspectRatio="none"
        className="aurora-wave-3 absolute -bottom-10 left-0 h-[38vh] w-[200%] blur-xl motion-reduce:animate-none"
      >
        <defs>
          <linearGradient id="waveGrad3" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.4" />
            <stop offset="50%" stopColor="#4F46E5" stopOpacity="0.44" />
            <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.4" />
          </linearGradient>
        </defs>
        <path
          fill="url(#waveGrad3)"
          d="M0 150 C 360 35, 360 35, 720 150 C 1080 265, 1080 265, 1440 150 C 1800 35, 1800 35, 2160 150 C 2520 265, 2520 265, 2880 150 L 2880 320 L 0 320 Z"
        />
      </svg>

      {/* Interactive pointer-following spotlight */}
      <div
        ref={layerRef}
        className="cursor-aura absolute inset-0 opacity-0 transition-opacity duration-500 motion-reduce:hidden"
      />
    </div>
  );
}
