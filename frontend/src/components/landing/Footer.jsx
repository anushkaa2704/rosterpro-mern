import React from 'react';
import { Layers, Shield, Calendar, MapPin, ExternalLink, Heart } from 'lucide-react';

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="py-16 bg-[#161619] border-t border-[rgba(255,255,255,0.08)] text-[#C5C5C8]">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          
          {/* Brand & Company Identity */}
          <div className="md:col-span-5 flex flex-col">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#950740] to-[#C3073F] border border-white/20 flex items-center justify-center shadow-md shadow-[#C3073F]/30">
                <span className="w-2.5 h-2.5 rounded-sm bg-white" />
              </div>
              <div className="flex flex-col">
                <span className="text-lg font-bold tracking-tight text-white leading-none">
                  Roster<span className="text-[#FF4D6D]">Pro</span>
                </span>
                <span className="text-[10px] font-semibold tracking-wider text-[#9CA3AF] uppercase mt-0.5">
                  Datastraw Technologies
                </span>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#9CA3AF] leading-relaxed max-w-sm mb-5 font-normal">
              Enterprise Workforce & Roster Management System. Tailored for Datastraw's omnichannel customer experience pods, multi-calendar D2C brands, and frontline specialists.
            </p>

            <div className="flex items-center gap-2 text-xs text-[#C5C5C8]">
              <MapPin className="w-4 h-4 text-[#FF4D6D] shrink-0" />
              <span>Ghatkopar West, Mumbai, Maharashtra, India</span>
            </div>

            <div className="mt-4 flex items-center gap-2 text-xs text-emerald-400 font-mono">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Deterministic Heuristic Engine Active</span>
            </div>
          </div>

          {/* Navigation Links Columns */}
          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            <div>
              <h4 className="text-xs uppercase font-mono font-bold tracking-wider text-white mb-4">
                Navigation
              </h4>
              <ul className="space-y-2.5 text-xs">
                <li>
                  <a href="#hero" className="hover:text-[#FF4D6D] transition-colors">
                    Overview
                  </a>
                </li>
                <li>
                  <a href="#problem" className="hover:text-[#FF4D6D] transition-colors">
                    Core Engine
                  </a>
                </li>
                <li>
                  <a href="#workflow" className="hover:text-[#FF4D6D] transition-colors">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#preview" className="hover:text-[#FF4D6D] transition-colors">
                    Capabilities
                  </a>
                </li>
                <li>
                  <a href="#impact" className="hover:text-[#FF4D6D] transition-colors">
                    Telemetry & FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs uppercase font-mono font-bold tracking-wider text-white mb-4">
                D2C Queues
              </h4>
              <ul className="space-y-2.5 text-xs text-[#9CA3AF]">
                <li>Customer Support (CS)</li>
                <li>Abandoned Cart (ACC)</li>
                <li>Customer Retention</li>
                <li>Logistics & NDR Resolution</li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs uppercase font-mono font-bold tracking-wider text-white mb-4">
                Datastraw Portals
              </h4>
              <ul className="space-y-2.5 text-xs">
                <li>
                  <a href="/login" className="hover:text-[#FF4D6D] transition-colors font-semibold text-white">
                    RBAC Sign In →
                  </a>
                </li>
                <li>
                  <a href="https://www.datastraw.in" target="_blank" rel="noreferrer" className="hover:text-[#FF4D6D] transition-colors flex items-center gap-1">
                    <span>Company Website</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </li>
                <li>
                  <span className="text-[#9CA3AF]">v2.4.0-Production</span>
                </li>
              </ul>
            </div>
          </div>

        </div>

        {/* Bottom Attribution Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#9CA3AF]">
          <div>
            © {currentYear} Datastraw Technologies. Built for Smart Roster Management System Assessment.
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span>Confidential & Proprietary</span>
            <span>•</span>
            <span className="text-white">Mumbai, IN</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
