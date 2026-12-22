import React from 'react';

export default function Badge({ children, variant = 'crimson', icon: Icon, className = '' }) {
  const variantStyles = {
    crimson: 'bg-[#950740]/25 text-[#FFFFFF] border-[#C3073F]/40 shadow-[0_0_15px_rgba(195,7,63,0.2)]',
    burgundy: 'bg-[#8F2232]/30 text-[#E0B2BA] border-[#8F2232]/50',
    grey: 'bg-[#4E4E50]/30 text-[#C5C5C8] border-[#4E4E50]/60',
    dark: 'bg-[#202024] text-[#FFFFFF] border-[rgba(255,255,255,0.12)]'
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tracking-wide border transition-colors ${
        variantStyles[variant] || variantStyles.crimson
      } ${className}`}
    >
      {Icon && <Icon className="w-3.5 h-3.5" />}
      {children}
    </span>
  );
}
