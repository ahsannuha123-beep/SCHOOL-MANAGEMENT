import React from 'react';

export const OFFICIAL_SCHOOL_LOGO_URL =
  '/assets/aistudio/InShot_20241220_220413615_10c9187f.jpg';

interface SchoolCrestProps {
  logoDataUrl?: string;
  size?: number;
  className?: string;
}

export const SchoolCrest: React.FC<SchoolCrestProps> = ({
  logoDataUrl,
  size = 40,
  className = '',
}) => {
  const src = logoDataUrl || OFFICIAL_SCHOOL_LOGO_URL;
  const paddingClass = size >= 96 ? 'p-1.5' : size >= 48 ? 'p-1' : 'p-0.5';

  return (
    <div
      style={{ width: size, height: size }}
      className={`bg-white rounded-lg ${paddingClass} flex items-center justify-center border border-slate-200/80 shadow-xs shrink-0 ${className}`}
    >
      <img
        src={src}
        alt="Al-Furkhan Muslim Maha Vidyalaya – Galewela Official School Emblem"
        referrerPolicy="no-referrer"
        onError={(e) => {
          const img = e.currentTarget;
          if (img.src !== window.location.origin + OFFICIAL_SCHOOL_LOGO_URL) {
            img.src = OFFICIAL_SCHOOL_LOGO_URL;
          }
        }}
        className="max-w-full max-h-full w-auto h-auto object-contain block"
      />
    </div>
  );
};
