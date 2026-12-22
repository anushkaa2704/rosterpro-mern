import React from 'react';

export default function GlowButton({
  children,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconPosition = 'right',
  className = '',
  onClick,
  href,
  ...props
}) {
  const sizeStyles = {
    sm: 'px-4 py-2 text-xs font-semibold',
    md: 'px-5 py-2.5 text-sm font-semibold',
    lg: 'px-7 py-3.5 text-sm md:text-base font-semibold'
  };

  const variantStyles = {
    primary:
      'bg-white text-[#1A1A1D] hover:bg-[#F2F2F5] shadow-[0_0_30px_rgba(195,7,63,0.35)] hover:shadow-[0_0_40px_rgba(195,7,63,0.6)] border border-white/30 transition-all duration-300 active:scale-[0.98]',
    secondary:
      'bg-[#222226] text-[#FFFFFF] hover:text-white border border-[rgba(255,255,255,0.16)] hover:border-[#C3073F] shadow-sm transition-all duration-300 active:scale-[0.98]',
    crimson:
      'bg-gradient-to-r from-[#950740] to-[#C3073F] text-white hover:from-[#800536] hover:to-[#a80636] shadow-[0_0_30px_rgba(195,7,63,0.5)] border border-[#C3073F]/50 transition-all duration-300 active:scale-[0.98]',
    outline:
      'bg-transparent text-[#FFFFFF] hover:text-white border border-[rgba(255,255,255,0.18)] hover:border-[#C3073F] transition-all duration-300 active:scale-[0.98]'
  };

  const Component = href ? 'a' : 'button';

  return (
    <Component
      href={href}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-xl transition-all duration-300 cursor-pointer ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {Icon && iconPosition === 'left' && <Icon className="w-4 h-4 shrink-0 transition-transform group-hover:-translate-x-0.5 text-[#C3073F]" />}
      <span>{children}</span>
      {Icon && iconPosition === 'right' && <Icon className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5 text-[#C3073F]" />}
    </Component>
  );
}
