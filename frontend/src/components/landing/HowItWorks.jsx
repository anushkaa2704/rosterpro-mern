import React from 'react';
import {
  CalendarDays,
  Users,
  Wand2,
  Send,
  Check
} from 'lucide-react';
import ScrollStack, { ScrollStackItem } from './ScrollStack';
import MaskedHeading from './MaskedHeading';

export default function HowItWorks() {
  const steps = [
    {
      step: '01',
      tag: 'STEP 1',
      title: 'Pick your brands & working hours',
      icon: CalendarDays,
      description:
        'Add your brands and pick when they are open — like 24/7 round-the-clock for AuraStyle, or closed on Sundays for GlowSkin.',
      highlights: [
        'Set 24/7 or Mon–Sat schedules',
        'Mark Sundays & holidays off',
        'Set minimum staff needed per shift'
      ],
      badge: 'Takes 2 minutes'
    },
    {
      step: '02',
      tag: 'STEP 2',
      title: 'Put employees in pods & track leaves',
      icon: Users,
      description:
        'Group your specialists into pods. The system automatically tracks who took leave, who earned comp-off, and who needs rest.',
      highlights: [
        'Auto-syncs employee leaves',
        '80% dedicated & 20% shared staff',
        'Guarantees rest between shifts'
      ],
      badge: 'Zero spreadsheet math'
    },
    {
      step: '03',
      tag: 'STEP 3',
      title: "Click 'Generate Roster' & let the engine solve it",
      icon: Wand2,
      description:
        'Just click Generate Roster! In under 1.5 seconds, it automatically creates the full month based on employee leaves and brand needs.',
      highlights: [
        'Solves full month in < 1.5 seconds',
        'Guaranteed zero double-bookings',
        'Fair weekend shifts for everyone'
      ],
      badge: '1-Click Auto Solver'
    },
    {
      step: '04',
      tag: 'STEP 4',
      title: 'Review, swap shifts & publish live',
      icon: Send,
      description:
        'Need to make a quick adjustment? Supervisors can swap shifts with one click, then hit Publish so staff see their shifts on their phones.',
      highlights: [
        'Quick 1-click shift swaps',
        'Instant warning if rules break',
        'Staff view shifts on their phones'
      ],
      badge: 'Ready to Dispatch'
    }
  ];

  return (
    <section id="workflow" className="py-16 md:py-22 bg-[#1A1A1D] relative overflow-hidden">
      {/* Background Lighting */}
      <div className="absolute top-1/3 left-1/3 w-[500px] h-[350px] bg-[#8F2232]/12 rounded-full blur-[140px] pointer-events-none -z-10" />

      <div className="max-w-5xl mx-auto px-4 sm:px-8">
        {/* Section Header: Masked Heading with Hero Chain Deep Red Metallic */}
        <div className="max-w-xl w-full mb-10">
          <MaskedHeading
            text="How RosterPro works."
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
            align="left"
            textScale={0.072}
            className="font-extrabold tracking-tight mb-2"
          />

          <p className="text-sm text-[#C5C5C8] mt-2 max-w-md">
            Create a full month's shift schedule in 4 simple, stress-free steps.
          </p>
        </div>

        {/* 3D Interactive Scroll Stack Chassis */}
        <div className="h-[460px] sm:h-[480px] w-full rounded-3xl bg-[#1A1A1D]/60 border border-white/10 shadow-2xl relative overflow-hidden p-2 sm:p-3">
          <ScrollStack
            itemDistance={90}
            itemStackDistance={20}
            stackPosition="10%"
            itemScale={0.035}
            baseScale={0.9}
            dimAmount={0.2}
            tiltAmount={2.5}
            rotationAmount={1}
            holdDistance={130}
            smoothScroll={true}
          >
            {steps.map((st) => {
              const IconComponent = st.icon;
              return (
                <ScrollStackItem
                  key={st.step}
                  itemClassName="bg-[#202024] border border-white/10 hover:border-white/20 transition-all text-white p-6 sm:p-7"
                >
                  <div className="flex flex-col justify-between h-full">
                    {/* Top: Step Badge & Title */}
                    <div>
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#950740]/30 border border-[#C3073F]/40 text-xs font-mono font-bold text-[#FF85A1]">
                          {st.tag}
                        </span>
                        <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-[#FF4D6D] shrink-0">
                          <IconComponent className="w-4 h-4" />
                        </div>
                      </div>

                      <h3 className="text-xl sm:text-2xl font-bold text-white mb-2">
                        {st.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#C5C5C8] leading-relaxed max-w-xl">
                        {st.description}
                      </p>
                    </div>

                    {/* Bottom: 3 Easy Highlights & Status Badge */}
                    <div className="pt-4 border-t border-white/5 flex flex-wrap items-center justify-between gap-3 mt-3">
                      <div className="flex flex-wrap gap-2">
                        {st.highlights.map((item, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5 border border-white/5 text-xs text-[#E5E7EB]"
                          >
                            <Check className="w-3.5 h-3.5 text-[#FF4D6D]" />
                            {item}
                          </span>
                        ))}
                      </div>

                      <span className="text-[11px] font-mono text-emerald-400 font-semibold px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20 shrink-0">
                        ✓ {st.badge}
                      </span>
                    </div>
                  </div>
                </ScrollStackItem>
              );
            })}
          </ScrollStack>
        </div>

      </div>
    </section>
  );
}
