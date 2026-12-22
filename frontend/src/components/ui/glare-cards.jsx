import React, { useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";

const GlareCard = React.forwardRef(
  (
    {
      children,
      className,
      glareColor = "rgba(255,255,255,0.2)",
      tiltIntensity = 15,
      ...props
    },
    ref
  ) => {
    const internalRef = useRef(null);
    const prefersReducedMotion = useReducedMotion();
    const [isHovered, setIsHovered] = useState(false);

    const mouseX = useMotionValue(0);
    const mouseY = useMotionValue(0);

    const springConfig = { damping: 25, stiffness: 150, mass: 0.6 };
    const springX = useSpring(mouseX, springConfig);
    const springY = useSpring(mouseY, springConfig);

    const handleMouseMove = (e) => {
      if (!internalRef.current || prefersReducedMotion) return;

      const rect = internalRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      
      const normalizedX = (e.clientX - centerX) / (rect.width / 2);
      const normalizedY = (e.clientY - centerY) / (rect.height / 2);

      mouseX.set(normalizedX);
      mouseY.set(normalizedY);
    };

    const handleMouseEnter = () => setIsHovered(true);
    const handleMouseLeave = () => {
      setIsHovered(false);
      mouseX.set(0);
      mouseY.set(0);
    };

    // 1. Perspective Tilt
    const rotateX = useTransform(springY, (y) => `${y * -tiltIntensity}deg`);
    const rotateY = useTransform(springX, (x) => `${x * tiltIntensity}deg`);

    // 2. The Interactive Glare (Moves with mouse)
    const backgroundGlare = useTransform([springX, springY], ([x, y]) => 
      `radial-gradient(circle at calc(50% + ${x * 100}%) calc(50% + ${y * 100}%), ${glareColor} 0%, transparent 80%)`
    );

    // 3. Dynamic Border Highlight (Simulates light hitting edge)
    const borderHighlight = useTransform([springX, springY], ([x, y]) =>
      `conic-gradient(from 0deg at calc(50% + ${x * 50}%) calc(50% + ${y * 50}%), transparent, ${glareColor}, transparent)`
    );

    // 4. Subtle Shimmer
    const shimmerX = useTransform(springX, (x) => `${x * -20}%`);

    return (
      <motion.div
        ref={(node) => {
          internalRef.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX: prefersReducedMotion ? 0 : rotateX,
          rotateY: prefersReducedMotion ? 0 : rotateY,
          transformStyle: "preserve-3d",
          perspective: 1000,
        }}
        className={cn(
          "relative group isolate overflow-hidden rounded-[2rem] border border-white/10 bg-zinc-900/50 backdrop-blur-xl p-8 transition-all duration-500",
          "hover:border-white/20 hover:shadow-[0_0_50px_-12px_rgba(0,0,0,0.8)]",
          className
        )}
        {...props}
      >
        {/* Layer 1: The Sharp Light Streak (Border Beam) */}
        <motion.div
          className="absolute inset-[-1px] z-30 opacity-0 transition-opacity duration-500 group-hover:opacity-100 pointer-events-none"
          style={{
            background: borderHighlight,
            WebkitMaskImage: "linear-gradient(#fff, #fff), linear-gradient(#fff, #fff)",
            WebkitMaskComposite: "destination-out",
            maskComposite: "exclude",
            padding: "1px",
          }}
        />

        {/* Layer 2: Main Radial Glare */}
        <motion.div
          className="pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-500 group-hover:opacity-100 mix-blend-soft-light"
          style={{ background: backgroundGlare }}
        />

        {/* Layer 3: Subtle Reflective Shimmer */}
        <motion.div
          className="pointer-events-none absolute inset-[-50%] z-0 rotate-[15deg] opacity-0 transition-opacity duration-1000 group-hover:opacity-10"
          style={{
            background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.4), transparent)",
            x: shimmerX,
          }}
        />

        {/* Content Container (Lifted in 3D Space) */}
        <div
          className="relative z-40 h-full w-full"
          style={{ 
            transform: prefersReducedMotion ? "none" : "translateZ(50px)",
            filter: isHovered ? "drop-shadow(0 20px 30px rgba(0,0,0,0.5))" : "none",
            transition: "filter 0.5s ease"
          }}
        >
          {children}
        </div>
      </motion.div>
    );
  }
);

GlareCard.displayName = "GlareCard";

export { GlareCard };
