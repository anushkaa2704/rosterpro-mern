import React from 'react';
import AccordionGallery from './AccordionGallery';
import MaskedHeading from './MaskedHeading';

const STAKEHOLDER_SLIDES = [
  {
    image: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=1200&auto=format&fit=crop',
    label: 'For Company',
    subtitle: '100% SLA fulfillment & zero queue gaps',
    link: '#preview'
  },
  {
    image: 'https://images.unsplash.com/photo-1551836022-d5d88e9218df?q=80&w=1200&auto=format&fit=crop',
    label: 'For Admins',
    subtitle: 'Autonomous solver in < 1.5 seconds',
    link: '#workflow'
  },
  {
    image: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?q=80&w=1200&auto=format&fit=crop',
    label: 'For Pod Leads',
    subtitle: '1-Click swaps with live conflict checks',
    link: '#preview'
  },
  {
    image: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=1200&auto=format&fit=crop',
    label: 'For Employees',
    subtitle: 'Fair weekend equity & rest guards',
    link: '#preview'
  },
  {
    image: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?q=80&w=1200&auto=format&fit=crop',
    label: 'For Brand Partners',
    subtitle: 'Dedicated pods & 24/7/365 coverage',
    link: '#problem'
  }
];

export default function ProductPreview() {
  return (
    <section id="preview" className="py-16 md:py-22 bg-[#1A1A1D] relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="absolute top-1/3 right-1/4 w-[600px] h-[400px] bg-[#950740]/15 rounded-full blur-[160px] pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        {/* Section Header: Masked Heading with continuous fluid motion */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <MaskedHeading
            text="Built for every stakeholder."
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
            How RosterPro brings mathematical clarity, fairness, and automated efficiency to every role in the organization.
          </p>
        </div>

        {/* The 5-Slide Accordion Gallery Slider */}
        <div className="rounded-3xl bg-[#202024]/60 border border-white/10 p-3 sm:p-5 backdrop-blur-md shadow-2xl shadow-black/60">
          <AccordionGallery
            items={STAKEHOLDER_SLIDES}
            defaultIndex={2}
            expandRatio={0.52}
            trigger="hover"
            accentColor="#C3073F"
            overlayColor="#1A1A1D"
            textColor="#ffffff"
            grayscale
            showLabels
            duration={0.6}
            ease="power3.out"
            parallax={0.5}
            tilt={8}
            stagger={0.06}
            height={480}
            gap={12}
            radius={18}
            orientation="horizontal"
          />
        </div>

      </div>
    </section>
  );
}
