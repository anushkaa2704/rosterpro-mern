import React, { useState, useEffect } from 'react';
import { Menu, X, ArrowRight, Shield, Sparkles } from 'lucide-react';
import GlowButton from '../common/GlowButton';

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 15);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { name: 'Overview', href: '#hero' },
    { name: 'Core Engine', href: '#problem' },
    { name: 'How It Works', href: '#workflow' },
    { name: 'Capabilities', href: '#preview' },
    { name: 'Telemetry & FAQ', href: '#impact' },
  ];

  return (
    <header
      style={{ top: 0, marginTop: 0 }}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 before:content-[''] before:absolute before:-top-32 before:left-0 before:right-0 before:h-32 before:bg-[#1A1A1D] before:pointer-events-none ${
        scrolled
          ? 'bg-[#1A1A1D]/90 backdrop-blur-2xl border-b border-white/15 py-3.5 shadow-2xl shadow-black/90'
          : 'bg-[#1A1A1D]/45 backdrop-blur-xl border-b border-white/10 py-5 sm:py-6 shadow-lg shadow-black/30'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        <div className="flex items-center justify-between">
          {/* Logo & Datastraw Brand Identity */}
          <a href="#hero" className="flex items-center gap-3.5 group">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-[#950740] to-[#C3073F] border border-white/20 flex items-center justify-center transition-transform group-hover:scale-105 shadow-md shadow-[#C3073F]/40">
              <span className="w-3 h-3 rounded-xs bg-white shadow-[0_0_8px_#ffffff]" />
            </div>
            <div className="flex flex-col text-left">
              <span className="text-lg sm:text-xl font-extrabold tracking-tight text-white leading-none">
                Roster<span className="text-[#FF4D6D]">Pro</span>
              </span>
              <span className="text-[10px] font-bold tracking-wider text-[#9CA3AF] uppercase mt-1">
                Datastraw CX Infrastructure
              </span>
            </div>
          </a>

          {/* Center Navigation Links - Translucent pill floating over the chain */}
          <nav className="hidden md:flex items-center gap-8 bg-[#202024]/70 border border-white/10 px-7 py-2.5 rounded-full backdrop-blur-md shadow-inner">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                className="text-xs font-semibold tracking-wide text-[#C5C5C8] hover:text-white transition-colors"
              >
                {link.name}
              </a>
            ))}
          </nav>

          {/* Right CTA */}
          <div className="hidden md:flex items-center gap-3.5">
            <a
              href="/login"
              className="text-xs font-semibold text-[#D1D5DB] hover:text-white px-4 py-2 rounded-xl border border-white/10 hover:border-white/25 hover:bg-white/5 transition-all"
            >
              Sign In
            </a>
            <GlowButton
              href="/login"
              variant="crimson"
              size="sm"
              className="text-xs uppercase tracking-wider font-bold shadow-md shadow-[#950740]/40"
            >
              RBAC Portal
            </GlowButton>
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2.5 text-[#C5C5C8] hover:text-white bg-[#202024] rounded-xl border border-white/10 focus:outline-none cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#1A1A1D]/98 backdrop-blur-2xl border-b border-white/10 px-6 py-5 transition-all duration-200">
          <div className="flex flex-col gap-3">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="text-sm font-semibold text-[#C5C5C8] hover:text-[#FF4D6D] transition-colors py-1.5"
              >
                {link.name}
              </a>
            ))}
            <div className="pt-3 border-t border-white/10 flex flex-col gap-2">
              <a
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center py-2 text-xs font-semibold text-white bg-white/5 border border-white/10 rounded-xl"
              >
                Sign In
              </a>
              <GlowButton
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                variant="crimson"
                size="md"
                className="w-full justify-center"
              >
                RBAC Portal
              </GlowButton>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
