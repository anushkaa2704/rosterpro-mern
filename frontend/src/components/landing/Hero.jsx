import React, { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import GlowButton from '../common/GlowButton';
import SculpturalHero3D from './SculpturalHero3D';

export default function Hero() {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e) => {
    const { innerWidth, innerHeight } = window;
    setMousePos({
      x: (e.clientX / innerWidth - 0.5) * 2,
      y: (e.clientY / innerHeight - 0.5) * 2
    });
  };

  return (
    <section
      id="hero"
      onMouseMove={handleMouseMove}
      className="relative min-h-[94vh] lg:min-h-screen pt-32 sm:pt-36 md:pt-42 pb-28 sm:pb-36 flex flex-col items-center text-center overflow-hidden bg-[#1A1A1D]"
    >
      {/* 3D Sculptural Red Metallic Chain in Background - 100% Crisp Full Opacity, NO bottom overlay or mask */}
      <div className="absolute inset-0 w-full h-full z-0 pointer-events-none overflow-hidden">
        <SculpturalHero3D mousePosition={mousePos} />
      </div>

      {/* Atmospheric Crimson Ambient Underglow Lighting */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] md:w-[1000px] h-[450px] md:h-[600px] bg-gradient-to-t from-[#8F2232]/30 via-[#950740]/15 to-transparent rounded-full blur-[160px] pointer-events-none -z-10 animate-pulse-crimson" />

      {/* Hero Content - elevated on top of background chain */}
      <div className="max-w-4xl mx-auto px-4 sm:px-8 z-10 flex flex-col items-center relative">
        {/* Eyebrow Label (Clean, no bubble loaders) */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#242428]/85 border border-white/10 shadow-lg backdrop-blur-md mb-6">
          <span className="w-2 h-2 rounded-full bg-[#FF4D6D] animate-ping" />
          <span className="text-[10px] sm:text-[11px] font-bold tracking-[0.2em] text-[#C5C5C8] uppercase font-mono">
            DATASTRAW CX INFRASTRUCTURE • HEURISTIC SOLVER
          </span>
        </div>

        {/* Main Heading */}
        <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-white leading-[1.08] mb-6 drop-shadow-md">
          Bring clarity to<br />
          <span className="bg-gradient-to-r from-[#FF4D6D] via-[#C3073F] to-[#950740] bg-clip-text text-transparent">
            every brand shift.
          </span>
        </h1>

        {/* Value Proposition Description */}
        <p className="text-base sm:text-lg text-[#C5C5C8] font-normal leading-relaxed max-w-xl mb-9 drop-shadow-sm">
          The deterministic workforce engine built for high-growth D2C brands. Orchestrate dedicated & shared specialist pods across Customer Support, Cart Recovery, Retention, and NDR with mathematical SLA protection.
        </p>

        {/* Action CTAs */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto">
          <GlowButton
            href="#problem"
            variant="secondary"
            size="lg"
            icon={ArrowRight}
            className="w-full sm:w-auto !bg-[#202024]/95 hover:!bg-[#28282E] !text-white border border-white/20 hover:border-[#FF4D6D] shadow-xl shadow-black/60 backdrop-blur-md"
          >
            Launch Interactive Demo
          </GlowButton>
          <GlowButton
            href="/login"
            variant="crimson"
            size="lg"
            className="w-full sm:w-auto uppercase tracking-wider font-bold shadow-xl shadow-[#950740]/30"
          >
            Access RBAC Portal
          </GlowButton>
        </div>
      </div>

      {/* Downward Scroll Cue */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center opacity-70 hover:opacity-100 transition-opacity">
        <a href="#problem" aria-label="Scroll to discover features" className="text-[#C5C5C8] flex flex-col items-center gap-1.5 text-xs font-mono group">
          <span className="text-[10px] tracking-widest uppercase group-hover:text-white transition-colors">SCROLL DOWN</span>
          <ChevronDown className="w-4 h-4 animate-bounce text-[#FF4D6D]" />
        </a>
      </div>
    </section>
  );
}
