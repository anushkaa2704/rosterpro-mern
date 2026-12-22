import React, { useState } from 'react';
import { GlareCard } from '@/components/ui/glare-cards';
import {
  Activity,
  Network,
  Sparkles,
  ChevronDown,
  HelpCircle,
  ShieldCheck,
  CheckCircle2,
  Clock
} from 'lucide-react';
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis
} from 'recharts';
import MaskedHeading from './MaskedHeading';

// Hourly Roster SLA Coverage Telemetry (24-Hour Cycle)
const coverageTelemetryData = [
  { time: '00:00', value: 96 },
  { time: '04:00', value: 95 },
  { time: '08:00', value: 99 },
  { time: '12:00', value: 100 },
  { time: '16:00', value: 99 },
  { time: '20:00', value: 100 },
  { time: '23:59', value: 98 },
];

// Shift Allocations across D2C Queues
const queueDistributionData = [
  { queue: 'CS', shifts: 180 },
  { queue: 'ACC', shifts: 125 },
  { queue: 'Retention', shifts: 90 },
  { queue: 'NDR', shifts: 75 },
];

const FAQ_ITEMS = [
  {
    question: 'How does RosterPro handle brands with different operating hours?',
    answer:
      'Brands have independent operating calendars in the database. For example, AuraStyle operates 24/7/365 continuous coverage, while GlowSkin Organics is closed on Sundays. The solver evaluates each brand’s schedule before assigning shifts, ensuring staff are never scheduled on closed days.'
  },
  {
    question: 'How does the 80/20 dedicated vs shared pod staffing work?',
    answer:
      'Approximately 80% of specialists are dedicated to a single brand to build deep process expertise. The remaining 20% form a cross-trained floater pool across queues (Customer Support, Abandoned Cart, Retention, and NDR) to cover approved leaves and volume spikes.'
  },
  {
    question: 'What happens when an employee takes an approved leave or weekly off?',
    answer:
      'All approved leaves, weekly rest days, and compensatory offs are recorded in the relational database ledger. The heuristic solver strictly excludes specialists on these dates, guaranteeing zero scheduling conflicts.'
  },
  {
    question: 'Can supervisors manually swap shifts?',
    answer:
      'Yes. Pod Leads and Admins can swap shifts with one click. The system immediately re-validates the change against rest rules (mandatory 12 hours) and double-booking guards before saving.'
  },
  {
    question: 'What happens if there are not enough employees to cover a shift?',
    answer:
      'RosterPro follows "Truth in Scheduling": it never invents fake or phantom assignments. If a shift cannot be staffed, it is recorded in the coverage gap ledger with the exact root cause so managers can make informed staffing decisions.'
  }
];

export default function OperationalImpact() {
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  return (
    <section id="impact" className="py-16 md:py-24 bg-[#1A1A1D] relative overflow-hidden">
      {/* Dynamic Background Ambient Lighting */}
      <div className="absolute top-1/4 -left-20 w-[500px] h-[500px] bg-[#8F2232]/12 rounded-full blur-[150px] pointer-events-none -z-10" />
      <div className="absolute bottom-10 -right-20 w-[600px] h-[600px] bg-[#950740]/10 rounded-full blur-[160px] pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        {/* Section Header: Masked Heading with continuous fluid motion */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <MaskedHeading
            text="Telemetry & operational FAQ."
            tag="h2"
            mediaType="image"
            src="https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1600&auto=format&fit=crop"
            tint="#950740"
            fillScale={1.35}
            parallax={24}
            drift={42}
            reveal="rise"
            trigger="view"
            duration={1.1}
            stagger={0.06}
            weight={800}
            align="center"
            textScale={0.068}
            className="font-extrabold tracking-tight mb-3"
          />
          <p className="text-sm sm:text-base text-[#C5C5C8] font-normal max-w-2xl mx-auto leading-relaxed">
            Real-time heuristic solver telemetry, continuous queue SLA fulfillment, and architectural answers.
          </p>
        </div>

        {/* 3D Interactive Glare Cards with Recharts Telemetry */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full max-w-7xl mx-auto mb-16">
          
          {/* Card 1: Recharts Area Animation - Live Flow */}
          <GlareCard
            tiltIntensity={12}
            glareColor="rgba(195, 7, 63, 0.25)"
            className="flex flex-col h-[440px] bg-[#202024]/60 border-white/10 p-7 justify-between"
          >
            <div className="flex justify-between items-start">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-emerald-400">
                  <Activity size={17} />
                  <span className="text-[11px] font-mono uppercase tracking-widest font-semibold">
                    Live Coverage
                  </span>
                </div>
                <h3 className="text-2xl font-bold text-white tracking-tight">SLA Fulfillment</h3>
              </div>
              <span className="text-3xl font-mono font-bold text-white/95">99.8%</span>
            </div>

            <div className="h-48 w-full mt-6">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={coverageTelemetryData}>
                  <defs>
                    <linearGradient id="colorValCrimson" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#C3073F" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#C3073F" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#161619',
                      border: '1px solid rgba(255,255,255,0.15)',
                      borderRadius: '10px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                    itemStyle={{ color: '#FF4D6D' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#FF4D6D"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#colorValCrimson)"
                    animationDuration={1800}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="pt-3 border-t border-white/5 flex items-center justify-between text-[11px] text-[#9CA3AF] font-mono">
              <span>24/7/365 Continuous</span>
              <span className="text-emerald-400 font-semibold">● 0 Uncovered Shifts</span>
            </div>
          </GlareCard>

          {/* Card 2: Interactive Media Focus - Heuristic Core */}
          <GlareCard
            tiltIntensity={18}
            glareColor="rgba(255, 77, 109, 0.35)"
            className="h-[440px] p-0 overflow-hidden group border-white/10 relative"
          >
            <div className="absolute inset-0 bg-gradient-to-t from-[#161619] via-[#161619]/40 to-transparent z-10" />
            <img
              src="https://images.unsplash.com/photo-1551288049-bebda4e38f71?q=80&w=1200&auto=format&fit=crop"
              alt="Heuristic Solver Core"
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110 grayscale group-hover:grayscale-0"
            />
            <div className="absolute inset-0 z-20 p-8 flex flex-col justify-end">
              <div className="translate-y-3 group-hover:translate-y-0 transition-transform duration-500">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#950740]/40 border border-[#C3073F]/50 text-[10px] font-mono font-bold text-[#FF85A1] uppercase tracking-wider mb-2.5">
                  Algorithm Engine
                </span>
                <h3 className="text-2xl font-bold text-white mb-2 tracking-tight">
                  Deterministic Core
                </h3>
                <p className="text-[#C5C5C8] text-xs leading-relaxed mb-5 opacity-90 group-hover:opacity-100 transition-opacity duration-500">
                  9-step heuristic solver enforcing brand calendars, mandatory 12-hour rest, and 80/20 dedicated pod allocations.
                </p>
                <div className="flex items-center gap-4">
                  <div className="h-[1px] flex-1 bg-white/20" />
                  <Sparkles className="text-[#FF4D6D] animate-pulse" size={16} />
                </div>
              </div>
            </div>
          </GlareCard>

          {/* Card 3: System Analytics Bar Chart - Solver Latency & Queue Capacity */}
          <GlareCard
            tiltIntensity={14}
            glareColor="rgba(244, 63, 94, 0.25)"
            className="h-[440px] flex flex-col justify-between bg-[#202024]/60 border-white/10 p-7"
          >
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <Network className="text-[#FF4D6D]" size={24} />
                <div className="flex gap-1.5">
                  {[...Array(3)].map((_, i) => (
                    <div
                      key={i}
                      className="w-1.5 h-1.5 rounded-full bg-[#FF4D6D] animate-bounce"
                      style={{ animationDelay: `${i * 0.2}s` }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[#9CA3AF] text-[11px] font-mono uppercase tracking-wider mb-1">
                  Solver Solve Velocity
                </p>
                <h3 className="text-4xl font-extrabold text-white tracking-tight font-mono">
                  &lt; 1.5<span className="text-[#FF4D6D] text-lg font-sans ml-1">sec</span>
                </h3>
              </div>
            </div>

            <div className="h-40 w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={queueDistributionData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                  <XAxis
                    dataKey="queue"
                    stroke="#9CA3AF"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#161619',
                      border: '1px solid rgba(255,255,255,0.15)',
                      borderRadius: '8px',
                      color: '#fff',
                      fontSize: '11px',
                    }}
                    cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  />
                  <Bar
                    dataKey="shifts"
                    fill="#C3073F"
                    radius={[6, 6, 0, 0]}
                    animationDuration={1500}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="pt-3 border-t border-white/5 flex items-center justify-between text-[11px] text-[#9CA3AF] font-mono">
              <span>4 D2C Queue Tracks</span>
              <span className="text-white font-medium">CS • ACC • RET • NDR</span>
            </div>
          </GlareCard>
        </div>

        {/* Operational FAQ Section Header */}
        <div className="max-w-3xl mx-auto mb-6 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-[#FF85A1] mb-3">
            <HelpCircle className="w-3.5 h-3.5 text-[#FF4D6D]" />
            <span>OPERATIONAL CLARITY</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Frequently Asked Questions
          </h3>
        </div>

        {/* Clean Accordion FAQ */}
        <div className="space-y-3 max-w-3xl mx-auto">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = openFaqIndex === index;
            return (
              <div
                key={index}
                className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
                  isOpen
                    ? 'bg-[#202024] border-[#C3073F]/50 shadow-lg shadow-[#950740]/15'
                    : 'bg-[#202024]/50 border-white/10 hover:border-white/20'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                  className="w-full text-left p-4 sm:p-5 flex items-center justify-between gap-4 cursor-pointer focus:outline-none"
                >
                  <span className="text-xs sm:text-sm font-semibold text-white">
                    {item.question}
                  </span>
                  <div
                    className={`w-6 h-6 rounded-lg bg-white/5 flex items-center justify-center shrink-0 text-[#FF4D6D] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 bg-[#C3073F]/20' : ''
                    }`}
                  >
                    <ChevronDown className="w-4 h-4" />
                  </div>
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-0 text-xs sm:text-sm text-[#C5C5C8] leading-relaxed border-t border-white/5 mt-0.5 pt-3">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
}