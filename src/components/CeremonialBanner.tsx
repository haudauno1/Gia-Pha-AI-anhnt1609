import React from 'react';

interface CeremonialBannerProps {
  clanName: string;
  subtitle?: string;
  motto?: string;
}

/**
 * Ornate Vietnamese Traditional Ceremonial Scroll Plaque flanked by Twin Golden Dragons
 * ("Song Long Chầu Cuốn Thư") — crisp SVG graphics that scale cleanly at any zoom & print DPI.
 */
export const CeremonialBanner: React.FC<CeremonialBannerProps> = ({
  clanName,
  subtitle,
  motto,
}) => {
  return (
    <div className="pointer-events-none flex flex-col items-center select-none">
      <div className="relative flex items-center justify-center gap-2 sm:gap-4">
        {/* Left Golden Dragon & Cloud Emblem */}
        <svg
          viewBox="0 0 130 92"
          className="h-16 w-24 shrink-0 drop-shadow-[0_2px_4px_rgba(120,70,10,0.28)] sm:h-20 sm:w-28"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="goldDragonL" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F8E28A" />
              <stop offset="50%" stopColor="#D4A017" />
              <stop offset="100%" stopColor="#9E6B08" />
            </linearGradient>
          </defs>
          {/* Auspicious clouds */}
          <path
            d="M14 70 C8 70, 6 60, 15 58 C18 49, 32 49, 36 56 C44 55, 48 64, 42 70 Z"
            fill="url(#goldDragonL)"
            opacity="0.35"
          />
          <path
            d="M66 80 C62 80, 60 73, 68 71 C72 64, 84 65, 87 71 C94 71, 96 79, 89 81 Z"
            fill="url(#goldDragonL)"
            opacity="0.4"
          />
          {/* Stylized Vietnamese Lý-Trần Golden Dragon facing right */}
          <path
            d="M18 54 C24 34, 42 22, 58 32 C68 38, 70 50, 82 47 C92 45, 98 31, 108 30 C116 29, 122 36, 118 44 C114 50, 104 49, 100 54 C92 64, 74 68, 60 58 C48 50, 38 62, 24 62 C18 62, 16 58, 18 54 Z"
            fill="url(#goldDragonL)"
            stroke="#7C4A03"
            strokeWidth="1.6"
          />
          {/* Dragon mane & dorsal crest */}
          <path
            d="M36 30 Q44 16 56 22 M54 24 Q64 14 73 24 M94 31 Q102 18 112 22 M104 28 Q114 19 122 25"
            fill="none"
            stroke="#B87A0A"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Dragon whisker & flaming pearl */}
          <path
            d="M118 39 Q126 35 128 29 M116 44 Q124 47 127 52"
            fill="none"
            stroke="#9E6B08"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="109" cy="36" r="2.2" fill="#6B0F14" />
          {/* Dragon scales detail */}
          <path
            d="M42 46 Q48 41 54 46 M58 49 Q65 44 71 49 M76 54 Q83 49 89 54"
            fill="none"
            stroke="#FFF4CC"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.85"
          />
        </svg>

        {/* Traditional Red-and-Gold Ceremonial Scroll Plaque (Cuốn Thư) */}
        <div className="relative flex flex-col items-center">
          {/* Top Sun/Pearl Crest */}
          <div className="mb-[-10px] z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#D4AF37] bg-gradient-to-b from-[#FCE68A] to-[#B8860B] shadow-md">
            <div className="h-2.5 w-2.5 rounded-full bg-[#8B1A1F]" />
          </div>

          <div className="relative rounded-xl border-[3px] border-[#D4AF37] bg-gradient-to-b from-[#8D1419] via-[#6D0D12] to-[#56090D] px-7 py-3.5 text-center shadow-[0_8px_24px_rgba(90,12,16,0.35)]">
            {/* Inner Gold Frame */}
            <div className="pointer-events-none absolute inset-1.5 rounded-lg border border-[#F3D77F]/55" />

            {/* Decorative corner flourishes */}
            <span className="absolute top-1 left-2 text-[10px] text-[#F3D77F]/80">❖</span>
            <span className="absolute top-1 right-2 text-[10px] text-[#F3D77F]/80">❖</span>
            <span className="absolute bottom-1 left-2 text-[10px] text-[#F3D77F]/80">❖</span>
            <span className="absolute bottom-1 right-2 text-[10px] text-[#F3D77F]/80">❖</span>

            <h2 className="font-serif-vn text-lg font-extrabold tracking-wider text-[#FDE68A] drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)] sm:text-2xl">
              {clanName}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-[11px] font-medium tracking-wide text-[#FDECC8]/90 sm:text-xs">
                {subtitle}
              </p>
            )}
          </div>

          {motto && (
            <p className="mt-1.5 rounded-full border border-[#D4AF37]/45 bg-[#FFF9EC]/90 px-4 py-0.5 font-serif-vn text-[11px] italic text-[#7A3E1D] shadow-xs">
              “{motto}”
            </p>
          )}
        </div>

        {/* Right Golden Dragon (Mirrored) */}
        <svg
          viewBox="0 0 130 92"
          className="h-16 w-24 shrink-0 -scale-x-100 drop-shadow-[0_2px_4px_rgba(120,70,10,0.28)] sm:h-20 sm:w-28"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="goldDragonR" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F8E28A" />
              <stop offset="50%" stopColor="#D4A017" />
              <stop offset="100%" stopColor="#9E6B08" />
            </linearGradient>
          </defs>
          <path
            d="M14 70 C8 70, 6 60, 15 58 C18 49, 32 49, 36 56 C44 55, 48 64, 42 70 Z"
            fill="url(#goldDragonR)"
            opacity="0.35"
          />
          <path
            d="M66 80 C62 80, 60 73, 68 71 C72 64, 84 65, 87 71 C94 71, 96 79, 89 81 Z"
            fill="url(#goldDragonR)"
            opacity="0.4"
          />
          <path
            d="M18 54 C24 34, 42 22, 58 32 C68 38, 70 50, 82 47 C92 45, 98 31, 108 30 C116 29, 122 36, 118 44 C114 50, 104 49, 100 54 C92 64, 74 68, 60 58 C48 50, 38 62, 24 62 C18 62, 16 58, 18 54 Z"
            fill="url(#goldDragonR)"
            stroke="#7C4A03"
            strokeWidth="1.6"
          />
          <path
            d="M36 30 Q44 16 56 22 M54 24 Q64 14 73 24 M94 31 Q102 18 112 22 M104 28 Q114 19 122 25"
            fill="none"
            stroke="#B87A0A"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M118 39 Q126 35 128 29 M116 44 Q124 47 127 52"
            fill="none"
            stroke="#9E6B08"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="109" cy="36" r="2.2" fill="#6B0F14" />
          <path
            d="M42 46 Q48 41 54 46 M58 49 Q65 44 71 49 M76 54 Q83 49 89 54"
            fill="none"
            stroke="#FFF4CC"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.85"
          />
        </svg>
      </div>
    </div>
  );
};
