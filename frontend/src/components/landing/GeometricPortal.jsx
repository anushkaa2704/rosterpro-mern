import React from 'react';

/**
 * GeometricPortal - Hypnotic multi-polygon mask reactor with contrast filter and hue-rotate
 * Adapted from user's custom CSS/SVG animation snippet.
 */
export default function GeometricPortal({ size = 110, className = '' }) {
  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      {/* Outer ambient glow */}
      <div 
        className="absolute rounded-full pointer-events-none animate-geo-colorize"
        style={{
          width: `${size * 1.3}px`,
          height: `${size * 1.3}px`,
          boxShadow: '0 0 35px 5px rgba(255, 77, 109, 0.45), 0 20px 60px 10px rgba(195, 7, 63, 0.35)',
          background: 'radial-gradient(circle, rgba(255,77,109,0.15) 0%, transparent 70%)'
        }}
      />

      {/* Rotating SVG Clipping Mask */}
      <div 
        className="relative rounded-full overflow-hidden flex items-center justify-center border border-white/20 shadow-2xl"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          background: 'linear-gradient(180deg, rgba(255,77,109,0.2) 0%, rgba(149,7,64,0.4) 100%)'
        }}
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 100 100"
          className="absolute inset-0 pointer-events-none"
        >
          <defs>
            <mask id="geometricClippingMask">
              <polygon points="0,0 100,0 100,100 0,100" fill="black" />
              <polygon points="25,25 75,25 50,75" fill="white" className="animate-geo-rotate" style={{ transformOrigin: '50% 50%' }} />
              <polygon points="50,25 75,75 25,75" fill="white" className="animate-geo-rotate-reverse" style={{ transformOrigin: '50% 50%' }} />
              <polygon points="35,35 65,35 50,65" fill="white" className="animate-geo-rotate" style={{ transformOrigin: '50% 50%', animationDelay: '-1s' }} />
              <polygon points="35,35 65,35 50,65" fill="white" className="animate-geo-rotate-reverse" style={{ transformOrigin: '50% 50%', animationDelay: '-1.5s' }} />
            </mask>
          </defs>
        </svg>

        {/* Central chromatic morphing box */}
        <div 
          className="w-full h-full animate-geo-colorize"
          style={{
            background: 'linear-gradient(135deg, #FF4D6D 0%, #C3073F 45%, #950740 75%, #0fb4ff 100%)',
            mask: 'url(#geometricClippingMask)',
            WebkitMask: 'url(#geometricClippingMask)'
          }}
        />

        {/* Inner specular core glass ring */}
        <div 
          className="absolute inset-2 rounded-full border border-white/30 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 15px rgba(255,255,255,0.4)'
          }}
        />
      </div>
    </div>
  );
}
