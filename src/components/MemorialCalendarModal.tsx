import React, { useMemo, useState } from 'react';
import { CalendarHeart, Flame, Search } from 'lucide-react';
import { getLunarMonthName, getTodayLunarSummary } from '@shared/lunar';
import { normalizeVietnamese } from '@shared/taboo';
import type { LunarMemorialItem } from '@shared/types';
import { ModalDialog } from './ModalDialog';

interface MemorialCalendarModalProps {
  open: boolean;
  clanName: string;
  memorials: LunarMemorialItem[];
  onClose: () => void;
  onJumpToMember: (memberId: string) => void;
}

export const MemorialCalendarModal: React.FC<MemorialCalendarModalProps> = ({
  open,
  clanName,
  memorials,
  onClose,
  onJumpToMember,
}) => {
  const [query, setQuery] = useState('');
  const [selectedMonth, setSelectedMonth] = useState<number>(0); // 0 = All months
  const today = useMemo(() => getTodayLunarSummary(), []);

  const filtered = useMemo(() => {
    const q = query.trim();
    const norm = normalizeVietnamese(q);
    return memorials.filter((item) => {
      if (selectedMonth > 0 && item.lunar_month !== selectedMonth) return false;
      if (!q) return true;
      return (
        normalizeVietnamese(item.full_name).includes(norm) ||
        normalizeVietnamese(item.spouse_name).includes(norm) ||
        item.lunar_date.includes(q) ||
        item.next_solar_date.includes(q)
      );
    });
  }, [memorials, query, selectedMonth]);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Lịch Giỗ Âm Lịch — ${clanName}`}
      subtitle={`Tổng hợp ${memorials.length} ngày giỗ Âm lịch từ Tháng Giêng - Tháng Chạp · Hôm nay: ${today.lunarLabel} (${today.solarLabel} DL)`}
      icon={<CalendarHeart className="h-5 w-5" />}
      maxWidthClass="w-[min(95vw,780px)]"
    >
      <div className="space-y-4">
        {/* Search Bar */}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B6B4A]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm tên cụ/ông/bà hoặc ngày giỗ (VD: 15/08)..."
            className="gp-input pl-9"
          />
        </div>

        {/* Lunar Month Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedMonth(0)}
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
              selectedMonth === 0
                ? 'bg-[#8B1A1F] text-[#FDE68A]'
                : 'border border-[#DFCEB2] bg-white text-[#5C4435] hover:bg-[#FAF1E2]'
            }`}
          >
            Cả năm ({memorials.length})
          </button>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
            const cnt = memorials.filter((x) => x.lunar_month === m).length;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMonth(m)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  selectedMonth === m
                    ? 'bg-[#8B1A1F] text-[#FDE68A]'
                    : cnt > 0
                    ? 'border border-[#DFCEB2] bg-white text-[#4A2511] hover:bg-[#FAF1E2]'
                    : 'border border-[#EFE6D6] bg-[#FAF6EE] text-[#A99585]'
                }`}
              >
                {m === 1 ? 'Giêng' : m === 12 ? 'Chạp' : `Th.${m}`}
                {cnt > 0 ? ` (${cnt})` : ''}
              </button>
            );
          })}
        </div>

        {/* Memorial Cards List */}
        {filtered.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#DFCEB2] bg-white py-10 text-center text-sm text-[#7A6355]">
            Không có ngày giỗ nào khớp điều kiện tìm kiếm.
          </p>
        ) : (
          <ul className="space-y-2">
            {filtered.map((item) => {
              const isSoon = item.days_until <= 14;
              return (
                <li
                  key={item.member_id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 transition ${
                    isSoon
                      ? 'border-[#C2410C]/45 bg-gradient-to-r from-[#FFF8EB] to-white shadow-xs'
                      : 'border-[#E6DAC4] bg-white hover:border-[#C5A472]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {/* Red Lunar Date Badge matching Video 1 */}
                    <div className="flex w-20 shrink-0 flex-col items-center justify-center rounded-xl border border-[#D4AF37]/60 bg-gradient-to-b from-[#9A1B1B] to-[#721015] px-2 py-1.5 text-center text-[#FFF8E7] shadow-xs">
                      <span className="text-sm font-extrabold leading-tight text-[#FDE68A]">
                        {item.lunar_date}
                      </span>
                      <span className="text-[10px] font-semibold tracking-wider text-[#FDECC8]/90">
                        ÂM LỊCH
                      </span>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onJumpToMember(item.member_id);
                          }}
                          className="font-serif-vn text-sm font-extrabold text-[#7A1116] hover:underline"
                        >
                          {item.full_name}
                        </button>
                        <span className="rounded bg-[#F5EBD8] px-1.5 py-0.5 text-[10px] font-bold text-[#6B4423]">
                          Đời {item.generation}
                        </span>
                        {item.is_martyr && (
                          <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            ★ Liệt sỹ
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#6B5446]">
                        {getLunarMonthName(item.lunar_month)}
                        {item.spouse_name ? ` · Phối ngẫu: ${item.spouse_name}` : ''}
                        {item.birth_date || item.death_date
                          ? ` (${item.birth_date || '?'} – ${item.death_date || '?'})`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        item.days_until === 0
                          ? 'bg-red-600 text-white'
                          : isSoon
                          ? 'bg-amber-100 text-[#9A3412]'
                          : 'bg-[#F5EFE4] text-[#5C4435]'
                      }`}
                    >
                      {isSoon && <Flame className="h-3 w-3 text-amber-600" />}
                      {item.days_until === 0 ? 'HÔM NAY!' : `Còn ${item.days_until} ngày`}
                    </span>
                    <p className="mt-0.5 text-[11px] text-[#7A6355]">
                      DL sắp tới: <strong>{item.next_solar_date}</strong>
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ModalDialog>
  );
};
