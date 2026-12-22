import React, { useEffect, useRef, useState } from 'react';

/**
 * ScrollFocusSection
 * Dims and blurs the section when it is outside the main viewport focus area.
 * As the user scrolls into the section, it smoothly transitions to 100% opacity,
 * full brightness, and sharp focus.
 */
export default function ScrollFocusSection({
  children,
  className = '',
  id,
  defaultFocused = false
}) {
  const ref = useRef(null);
  const [isFocused, setIsFocused] = useState(defaultFocused);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Check if user prefers reduced motion
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (prefersReducedMotion) {
      setIsFocused(true);
      return;
    }

    const checkVisibility = () => {
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Focused when the section overlaps the central 70% of the screen
      const inFocus = rect.top < vh * 0.8 && rect.bottom > vh * 0.2;
      setIsFocused(inFocus);
    };

    checkVisibility();

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsFocused(entry.isIntersecting);
      },
      {
        root: null,
        rootMargin: '-12% 0px -15% 0px',
        threshold: [0.08, 0.2]
      }
    );

    observer.observe(el);

    // Also listen to window scroll to update focus dynamically
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          checkVisibility();
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, []);

  return (
    <div
      id={id}
      ref={ref}
      className={`transition-all duration-700 ease-out will-change-transform ${
        isFocused
          ? 'opacity-100 scale-100 filter-none translate-y-0'
          : 'opacity-30 scale-[0.985] translate-y-4 blur-[1px] brightness-[0.6]'
      } ${className}`}
    >
      {children}
    </div>
  );
}
