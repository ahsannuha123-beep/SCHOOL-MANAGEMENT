import React from 'react';

export const AmbientGlassBackground: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="no-print fixed inset-0 z-0 overflow-hidden pointer-events-none select-none"
    >
      {/* Calm, deep institutional burgundy-maroon backdrop */}
      <div
        className="absolute inset-0 transition-colors duration-300"
        style={{
          background: 'var(--af-canvas-gradient, var(--af-page-bg))',
        }}
      />

      {/* Subtle architectural vignette for depth */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(255, 255, 255, 0.04) 0%, transparent 65%), radial-gradient(ellipse 95% 80% at 50% 100%, rgba(12, 2, 5, 0.55) 0%, transparent 75%)',
        }}
      />

      {/* Soft diffused warm gold accent wash (top-left) */}
      <div
        className="af-orb-gold absolute -top-40 -left-32 w-[560px] h-[560px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--af-banner-gold) 18%, transparent) 0%, transparent 68%)',
          filter: 'blur(72px)',
          transform: 'translateZ(0)',
        }}
      />

      {/* Soft diffused sky-slate wash (top-right) */}
      <div
        className="af-orb-sky absolute -top-28 right-[-10%] w-[560px] h-[560px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--af-secondary) 14%, transparent) 0%, transparent 70%)',
          filter: 'blur(80px)',
          transform: 'translateZ(0)',
        }}
      />

      {/* Subtle emerald/maroon depth wash (bottom-right) */}
      <div
        className="af-orb-green absolute -bottom-40 right-[8%] w-[520px] h-[520px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--af-success) 11%, transparent) 0%, transparent 70%)',
          filter: 'blur(80px)',
          transform: 'translateZ(0)',
        }}
      />
    </div>
  );
};
