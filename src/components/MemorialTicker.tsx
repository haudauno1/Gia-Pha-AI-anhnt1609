import React, { useMemo } from 'react';
import { Calendar, Flame } from 'lucide-react';
import { getTodayLunarSummary } from '@shared/lunar';
import type { LunarMemorialItem } from '@shared/types';

interface MemorialTickerProps {
  memorials: LunarMemorialItem[];
  onSelectMember: (memberId: string) => void;
  onOpenCalendar: () => void;
}

/**
 * Upcoming Lunar Memorial Reminder Bar directly below the header (matching Video 2):
 * Displays today's Vietnamese lunar date and the nearest upcoming ngày giỗ with countdown badges.
 */
export const MemorialTicker: React.FC<MemorialTickerProps> = ({
  memorials,
  onSelectMember,
  onOpenCalendar,
}) => {
  const today = useMemo(() => getTodayLunarSummary(), []);

  const upcoming = useMemo(() => {
    return [...memorials]
      .sort((a, b) => a.days_until - b.days_until)
      .slice(0, 6);
  }, [memorials]);

  if (upcoming.length === 0) return null;

  return (
    <div className="no-print z-20 flex shrink-0 items-center gap-2 border-b border-[#DFCEB2] bg-gradient-to-r from-[#FFF7E2] via-[#FEF1CF] to-[#FFF7E2] px-3 py-1.5 text-xs text-[#4A2511] shadow-xs sm:px-4">
      {/* Today Lunar Date Badge */}
      <button
        type="button"
        onClick={onOpenCalendar}
        className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[#D4AF37]/60 bg-[#7A1116] px-2.5 py-0.5 text-[11px] font-semibold text-[#FDE68A] transition hover:bg-[#93181E] md:inline-flex"
        title="Mở toàn bộ Lịch Giỗ Âm Lịch"
      >
        <Calendar className="h-3 w-3" />
        <span>Hôm nay: {today.lunarLabel}</span>
      </button>

      <div className="flex shrink-0 items-center gap-1 font-bold text-[#9A1B1B]">
        <Flame className="h-3.5 w-3.5 text-amber-600" />
        <span className="text-[11px] tracking-wide uppercase">Giỗ sắp tới:</span>
      </div>

      {/* Horizontal scrollable reminder pills */}
      <div className="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto py-0.5">
        {upcoming.map((item) => {
          const isToday = item.days_until === 0;
          const isUrgent = item.days_until <= 7;
          return (
            <button
              key={item.member_id}
              type="button"
              onClick={() => onSelectMember(item.member_id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                isToday
                  ? 'border-red-600 bg-red-600 font-bold text-white shadow-xs'
                  : isUrgent
                  ? 'border-[#C2410C]/50 bg-[#FFEDD5] font-semibold text-[#7C2D12] hover:bg-[#FED7AA]'
                  : 'border-[#D9C4A1] bg-white/85 text-[#4A2511] hover:border-[#B8860B] hover:bg-white'
              }`}
              title={`Dương lịch: ${item.next_solar_date} • Nhấn để xem hồ sơ ${item.full_name}`}
            >
              <span className="font-bold">
                {item.generation <= 2 ? 'CỤ' : 'ĐỜI ' + item.generation}:
              </span>
              <span className="max-w-[140px] truncate font-semibold">{item.full_name}</span>
              <span className={isToday ? 'text-amber-200' : 'font-bold text-[#9A1B1B]'}>
                ({item.lunar_date} ÂL)
              </span>
              <span className="opacity-40">•</span>
              <span
                className={
                  isToday
                    ? 'font-extrabold underline'
                    : isUrgent
                    ? 'font-bold text-[#B91C1C]'
                    : 'font-medium text-[#7A5438]'
                }
              >
                {isToday ? 'HÔM NAY!' : `Còn ${item.days_until} ngày`}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onOpenCalendar}
        className="shrink-0 text-[11px] font-bold text-[#8B1A1F] underline-offset-2 hover:underline"
      >
        Xem {memorials.length} ngày giỗ →
      </button>
    </div>
  );
};
