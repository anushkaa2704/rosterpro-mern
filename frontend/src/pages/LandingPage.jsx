import React from 'react';
import Navbar from '../components/landing/Navbar';
import Hero from '../components/landing/Hero';
import ProblemComplexity from '../components/landing/ProblemComplexity';
import HowItWorks from '../components/landing/HowItWorks';
import ProductPreview from '../components/landing/ProductPreview';
import OperationalImpact from '../components/landing/OperationalImpact';
import Footer from '../components/landing/Footer';
import ScrollFocusSection from '../components/landing/ScrollFocusSection';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#1A1A1D] text-white selection:bg-[#950740] selection:text-white overflow-x-hidden font-sans">
      <Navbar />
      <main>
        {/* Top Hero Section */}
        <Hero />

        {/* Dynamic Focus Sections: Dimmed/dull until scrolled into view */}
        <ScrollFocusSection id="problem-focus">
          <ProblemComplexity />
        </ScrollFocusSection>

        <ScrollFocusSection id="how-it-works-focus">
          <HowItWorks />
        </ScrollFocusSection>

        <ScrollFocusSection id="preview-focus">
          <ProductPreview />
        </ScrollFocusSection>

        <ScrollFocusSection id="impact-focus">
          <OperationalImpact />
        </ScrollFocusSection>
      </main>
      <Footer />
    </div>
  );
}
