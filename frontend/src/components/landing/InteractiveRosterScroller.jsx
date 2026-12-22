import React, { useState, useEffect } from 'react';
import {
  CalendarDays,
  ShieldCheck,
  Cpu,
  Sparkles,
  Users,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Zap,
  Play
} from 'lucide-react';
import GeometricPortal from './GeometricPortal';
import GlowButton from '../common/GlowButton';

export default function InteractiveRosterScroller() {
  const [activeStep, setActiveStep] = useState(0);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulatedCount, setSimulatedCount] = useState(0);

  const steps = [
    {
      id: 'step1',
      title: '01 / Ingest Calendars',
      tag: 'Multi-Brand Cadence',
      headline: '3 Calendars Ingested Instantly',
      badge: '365 Days • Mon–Sat • Holiday Rules',
      preview: {
        item1: { label: 'AuraStyle', sub: '365 Days / 24x7', status: 'Active SLA', color: 'text-[#FF4D6D]' },
        item2: { label: 'GlowSkin', sub: 'Mon–Sat (Sun Closed)', status: 'Closed Sun', color: 'text-emerald-400' },
        item3: { label: 'UrbanKicks', sub: 'Gazetted Holiday Exempt', status: 'Comp-Off Auto', color: 'text-amber-400' },
      }
    },
    {
      id: 'step2',
      title: '02 / Filter Availability',
      tag: 'Human Constraints',
      headline: 'Leaves & Weekly Offs Subtracted',
      badge: '100% Labor Law Compliant',
      preview: {
        item1: { label: 'Amit Patel', sub: 'Approved Medical Leave', status: 'Excluded Nov 12', color: 'text-[#FF85A1]' },
        item2: { label: 'Rohan Mehta', sub: 'Rotational Weekly Off', status: 'Off Nov 13', color: 'text-sky-300' },
        item3: { label: 'Priya Sharma', sub: 'Public Holiday Comp-Off', status: '+1 Day Accrued', color: 'text-amber-300' },
      }
    },
    {
      id: 'step3',
      title: '03 / Solve Constraints',
      tag: 'Deterministic Engine',
      headline: 'Zero Conflict Solver in 1.4s',
      badge: 'Zero Double Booking Guarantee',
      preview: {
        item1: { label: 'Morning Shift', sub: '07:00 – 15:30 IST', status: '10/10 Staffed', color: 'text-emerald-400' },
        item2: { label: 'Afternoon Shift', sub: '15:00 – 23:30 IST', status: '10/10 Staffed', color: 'text-emerald-400' },
        item3: { label: 'Night Shift', sub: '23:00 – 07:30 IST', status: '10/10 Staffed', color: 'text-emerald-400' },
      }
    },
    {
      id: 'step4',
      title: '04 / Dispatch & Audit',
      tag: 'Live Governance',
      headline: 'Role-Based Supervision & Audit',
      badge: 'Version V1 Published Live',
      preview: {
        item1: { label: 'Super Admin', sub: 'Sarah Jenkins', status: 'V1 Locked & Live', color: 'text-[#FF4D6D]' },
        item2: { label: 'Pod Lead Alpha', sub: 'Priya Sharma', status: 'Shift Swap Ready', color: 'text-purple-300' },
        item3: { label: 'Employee Mobile', sub: 'Frontline Portal', status: 'Synced', color: 'text-emerald-400' },
      }
    }
  ];

  const handleSimulate = () => {
    setIsSimulating(true);
    setSimulatedCount(0);
    const interval = setInterval(() => {
      setSimulatedCount((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsSimulating(false);
          setActiveStep((current) => (current + 1) % steps.length);
          return 100;
        }
        return prev + 25;
      });
    }, 120);
  };

  const curr = steps[activeStep];

  return (
    <div className="w-full max-w-6xl mx-auto py-12">
      {/* Interactive Navigation Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-8">
        {steps.map((st, idx) => (
          <button
            key={st.id}
            onClick={() => setActiveStep(idx)}
            className={`px-4 py-3 rounded-2xl border text-left transition-all duration-300 cursor-pointer ${
              activeStep === idx
                ? 'bg-[#222226] border-[#FF4D6D] shadow-lg shadow-[#C3073F]/25 -translate-y-1'
                : 'bg-[#1A1A1D] border-white/10 hover:border-white/20 text-[#9CA3AF]'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className={`text-[11px] font-mono font-bold ${activeStep === idx ? 'text-[#FF4D6D]' : 'text-neutral-500'}`}>
                {st.title}
              </span>
              {activeStep === idx && <span className="w-2 h-2 rounded-full bg-[#FF4D6D] animate-ping" />}
            </div>
            <div className="text-xs font-extrabold text-white line-clamp-1">{st.tag}</div>
          </button>
        ))}
      </div>

      {/* Main High-Tech Terminal Card */}
      <div className="bg-[#1F1F24] border border-white/10 rounded-3xl p-6 sm:p-10 shadow-2xl relative overflow-hidden">
        {/* Subtle decorative glow */}
        <div className="absolute top-0 right-1/4 w-80 h-80 bg-[#C3073F]/15 rounded-full blur-[100px] pointer-events-none" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          
          {/* Left Column: Visual Headline & Controls */}
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-mono text-[#FF85A1]">
              <Sparkles className="w-3.5 h-3.5 text-[#FF4D6D]" />
              <span>{curr.badge}</span>
            </div>

            <h3 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
              {curr.headline}
            </h3>

            <p className="text-xs sm:text-sm text-[#C5C5C8] leading-relaxed">
              Real-time heuristic evaluation running inside the browser & SQLite backend. No spreadsheets. No double booking. Complete mathematical certainty.
            </p>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleSimulate}
                disabled={isSimulating}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#950740] to-[#C3073F] text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-[#C3073F]/30 hover:scale-105 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSimulating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Solving {simulatedCount}%...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    <span>Run Interactive Demo</span>
                  </>
                )}
              </button>

              <GlowButton href="/login" variant="secondary" size="sm">
                View in Portal →
              </GlowButton>
            </div>
          </div>

          {/* Right Column: Visual Telemetry Display */}
          <div className="lg:col-span-6 bg-[#161619] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-3 relative shadow-inner">
            <div className="flex items-center justify-between pb-3 border-b border-white/10 text-xs font-mono">
              <span className="text-[#9CA3AF]">Engine Telemetry</span>
              <span className="text-emerald-400 font-bold">100% Constraints Met</span>
            </div>

            {/* 3 Live Telemetry Rows */}
            {Object.values(curr.preview).map((p, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-[#202024] border border-white/5 flex items-center justify-between transition-all hover:border-white/15"
              >
                <div>
                  <div className="text-xs font-bold text-white">{p.label}</div>
                  <div className="text-[11px] text-[#9CA3AF] mt-0.5">{p.sub}</div>
                </div>
                <span className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-white/5 border border-white/10 ${p.color}`}>
                  {p.status}
                </span>
              </div>
            ))}

            {/* Bottom Engine Specs */}
            <div className="pt-2 flex items-center justify-between text-[11px] text-[#9CA3AF] font-mono">
              <span>Execution: 1.42s</span>
              <span>Double Booking: 0</span>
              <span className="text-emerald-400 font-bold">Audit: Verified</span>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
