import React from 'react';
import InfiniteMenu from './InfiniteMenu';
import MaskedHeading from './MaskedHeading';

const ENGINE_ITEMS = [
  {
    image: 'https://images.unsplash.com/photo-1551836022-d5d88e9218df?q=80&w=1200&auto=format&fit=crop',
    link: '#workflow',
    title: 'Heuristic Solver',
    description: 'Builds a conflict-free monthly schedule in under 1.5 seconds.'
  },
  {
    image: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?q=80&w=1200&auto=format&fit=crop',
    link: '#workflow',
    title: 'Brand Calendars',
    description: 'Enforces 24/7 continuous coverage or custom Sunday closures.'
  },
  {
    image: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?q=80&w=1200&auto=format&fit=crop',
    link: '#workflow',
    title: 'Pod Governance',
    description: '80% dedicated brand staff with 20% flexible shared pool.'
  },
  {
    image: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?q=80&w=1200&auto=format&fit=crop',
    link: '#workflow',
    title: 'Conflict Shield',
    description: 'Guarantees zero double-booking and automatic rest guards.'
  },
  {
    image: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=1200&auto=format&fit=crop',
    link: '#workflow',
    title: 'Live Shift Swaps',
    description: 'Instant supervisor adjustments with live phone sync for staff.'
  },
  {
    image: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=1200&auto=format&fit=crop',
    link: '#preview',
    title: 'Company SLA Guard',
    description: '100% SLA fulfillment with zero unstaffed shift gaps.'
  },
  {
    image: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?q=80&w=1200&auto=format&fit=crop',
    link: '#workflow',
    title: 'Admin Automation',
    description: 'Saves 20+ hours of manual spreadsheet scheduling each month.'
  },
  {
    image: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=1200&auto=format&fit=crop',
    link: '#preview',
    title: 'Employee Rest & Equity',
    description: 'Guaranteed 12-hour rest, protected leaves, and mobile roster view.'
  },
  {
    image: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?q=80&w=1200&auto=format&fit=crop',
    link: '#preview',
    title: 'Brand Partner Network',
    description: 'Certified dedicated specialists upholding 365-day continuous CX.'
  }
];

export default function ProblemComplexity() {
  return (
    <section id="problem" className="relative py-16 md:py-22 bg-[#1A1A1D] overflow-hidden">
      {/* Background Ambient Glows */}
      <div className="absolute top-1/2 left-0 w-96 h-96 bg-[#8F2232]/15 rounded-full blur-[140px] pointer-events-none -z-10" />
      <div className="absolute bottom-10 right-10 w-96 h-96 bg-[#950740]/10 rounded-full blur-[140px] pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        {/* Header: Masked Heading with continuous fluid motion */}
        <div className="max-w-xl mb-8">
          <MaskedHeading
            text="Interactive 3D engine view."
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
          <p className="text-sm text-[#C5C5C8] mt-1.5 max-w-lg">
            Drag the sphere to explore how RosterPro balances brands, staff, and shifts.
          </p>
        </div>

        {/* 3D InfiniteMenu Sphere Canvas with 9 Curated Items */}
        <div className="h-[500px] sm:h-[540px] md:h-[580px] w-full rounded-3xl bg-[#1A1A1D]/80 border border-white/10 shadow-2xl relative overflow-hidden">
          <InfiniteMenu
            items={ENGINE_ITEMS}
            count={140}
            tileSize={0.65}
            roundness={0.22}
            zoom={1.65}
            pullBack={1}
            stretch={0.6}
            inertia={0.65}
            autoplay={3.5}
            grayscale={false}
            dim={0.35}
            intro={true}
            showInfo={true}
            theme="dark"
            accentColor="#C3073F"
          />
        </div>

      </div>
    </section>
  );
}
