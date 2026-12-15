import React, { useId } from 'react';
import { Award, BarChart3, CheckCircle2, HeartPulse, Users } from 'lucide-react';
import type { ClanStats } from '@shared/types';
import { ModalDialog } from './ModalDialog';

interface StatsModalProps {
  open: boolean;
  clanName: string;
  stats: ClanStats;
  onClose: () => void;
  onJumpToMember: (memberId: string) => void;
}

export const StatsModal: React.FC<StatsModalProps> = ({
  open,
  clanName,
  stats,
  onClose,
  onJumpToMember,
}) => {
  const tableCaptionId = useId();

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Thống Kê Gia Phả"
      subtitle={`${clanName} · Tổng quan nhân khẩu, vinh danh Liệt sỹ & phân bổ theo từng thế hệ`}
      icon={<BarChart3 className="h-5 w-5" />}
      maxWidthClass="w-[min(95vw,780px)]"
    >
      <div className="space-y-5">
        {/* Top KPI Cards matching Video 1 */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatKpi
            label="Tổng số thành viên"
            value={stats.total}
            accent="border-[#D4AF37] bg-gradient-to-b from-[#FFFDF7] to-[#FEF4DC] text-[#7A1116]"
            icon={<Users className="h-4 w-4 text-[#B8860B]" />}
          />
          <StatKpi
            label="Còn sống"
            value={stats.alive}
            accent="border-emerald-300 bg-emerald-50/70 text-emerald-900"
            icon={<HeartPulse className="h-4 w-4 text-emerald-600" />}
          />
          <StatKpi
            label="Đã khuất"
            value={stats.deceased}
            accent="border-amber-300 bg-amber-50/70 text-amber-900"
          />
          <StatKpi
            label="Đã xác minh"
            value={`${stats.verified_count}/${stats.total}`}
            accent="border-sky-300 bg-sky-50/70 text-sky-900"
            icon={<CheckCircle2 className="h-4 w-4 text-sky-600" />}
          />
        </div>

        {/* Dedicated Martyrs Honor Roll (Vinh danh Liệt sỹ — Video 1) */}
        <section className="rounded-2xl border-2 border-[#B91C1C]/40 bg-gradient-to-br from-[#FFF5F5] via-[#FFFDF9] to-[#FEF3C7]/45 p-4 shadow-xs">
          <h2 className="flex items-center gap-2 font-serif-vn text-sm font-extrabold text-[#9A1B1B]">
            <Award className="h-5 w-5 text-[#B91C1C]" />
            <span>Tổ Quốc Ghi Công — Danh Sách Liệt Sỹ ({stats.martyrs_count})</span>
          </h2>
          {stats.martyrs.length === 0 ? (
            <p className="mt-2 text-xs text-[#7A6355]">Chưa ghi nhận Liệt sỹ trong dữ liệu hiện tại.</p>
          ) : (
            <ul className="mt-2.5 divide-y divide-rose-200/70">
              {stats.martyrs.map((m) => (
                <li
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onJumpToMember(m.id);
                      }}
                      className="font-serif-vn font-extrabold text-[#8B1A1F] hover:underline"
                    >
                      ★ {m.full_name}
                    </button>
                    <span className="ml-2 font-semibold text-[#5C4435]">
                      — Đời {m.generation} · {m.birth_date || '?'} – {m.death_date || 'Chưa rõ năm hy sinh'}
                    </span>
                    {m.awards && <p className="text-[11px] text-[#7A6355]">{m.awards}</p>}
                  </div>
                  {m.lunar_death_date && (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-[#9A1B1B]">
                      Giỗ {m.lunar_death_date} ÂL
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Generation Breakdown Responsive Semantic Table (Modern Web Guidance) */}
        <section>
          <h2 id={tableCaptionId} className="mb-2 font-serif-vn text-sm font-bold text-[#7A1116]">
            Phân bổ thành viên theo từng thế hệ (Đời 1 – Đời {stats.generations})
          </h2>
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={tableCaptionId}
            className="gp-table-region styled-scroll max-h-80"
          >
            <table className="gp-table">
              <thead>
                <tr className="text-xs font-bold text-[#5C2B1A]">
                  <th scope="col">Đời</th>
                  <th scope="col">Tổng</th>
                  <th scope="col">Xuất đinh (Đẻ)</th>
                  <th scope="col">Vợ / Con gái</th>
                  <th scope="col">Còn sống / Khuất</th>
                  <th scope="col" className="hidden sm:table-cell">
                    Tỷ trọng
                  </th>
                </tr>
              </thead>
              <tbody>
                {stats.by_generation.map((row) => {
                  const pct = stats.total > 0 ? Math.round((row.total / stats.total) * 100) : 0;
                  return (
                    <tr key={row.generation} className="text-xs">
                      <th scope="row" className="font-bold text-[#7A1116]">
                        Đời {row.generation}
                      </th>
                      <td className="font-extrabold text-[#2C1810]">{row.total}</td>
                      <td className="font-semibold text-[#9A1B1B]">{row.xuat_dinh}</td>
                      <td className="font-semibold text-sky-800">{row.vo_con_gai}</td>
                      <td>
                        <span className="font-semibold text-emerald-700">{row.alive}</span>
                        <span className="mx-1 text-[#9E8878]">/</span>
                        <span className="text-[#7A6355]">{row.deceased}</span>
                      </td>
                      <td className="hidden w-36 sm:table-cell">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFE4D2]">
                            <div
                              style={{ width: `${Math.max(4, pct)}%` }}
                              className="h-full rounded-full bg-gradient-to-r from-[#8B1A1F] to-[#D4AF37]"
                            />
                          </div>
                          <span className="w-8 text-right text-[11px] font-semibold text-[#6B5446]">
                            {pct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </ModalDialog>
  );
};

const StatKpi: React.FC<{
  label: string;
  value: string | number;
  accent: string;
  icon?: React.ReactNode;
}> = ({ label, value, accent, icon }) => (
  <div className={`rounded-xl border p-3 text-center shadow-xs ${accent}`}>
    <div className="flex items-center justify-center gap-1 text-[11px] font-semibold opacity-85">
      {icon}
      <span>{label}</span>
    </div>
    <p className="mt-1 font-serif-vn text-2xl font-extrabold">{value}</p>
  </div>
);
