import React from 'react';
import type { ClanSettings, ClanStats, LunarMemorialItem, Member } from '@shared/types';

interface PrintableDirectoryProps {
  settings: ClanSettings;
  stats: ClanStats;
  members: Member[];
  memorials: LunarMemorialItem[];
}

export const PrintableDirectory: React.FC<PrintableDirectoryProps> = ({
  settings,
  stats,
  members,
  memorials,
}) => {
  const byId = new Map(members.map((m) => [m.id, m]));
  const grouped = new Map<number, Member[]>();
  for (const m of members) {
    const arr = grouped.get(m.generation) ?? [];
    arr.push(m);
    grouped.set(m.generation, arr);
  }
  const generations = Array.from(grouped.keys()).sort((a, b) => a - b);

  return (
    <article className="print-only p-4 text-black">
      <div className="border-b-2 border-[#7A1116] pb-4 text-center">
        <h1 className="font-serif-vn text-2xl font-extrabold text-[#7A1116]">
          {settings.clan_name}
        </h1>
        {settings.clan_subtitle && <p className="mt-1 text-sm">{settings.clan_subtitle}</p>}
        {settings.scroll_motto && (
          <p className="mt-1 font-serif-vn text-xs italic">“{settings.scroll_motto}”</p>
        )}
        <p className="mt-2 text-xs">
          Quê quán: {settings.hometown} · Từ đường: {settings.ancestral_hall}
        </p>
        <p className="mt-1 text-xs font-semibold">
          Tổng: {stats.total} người · {stats.generations} đời · Còn sống: {stats.alive} · Đã khuất:{' '}
          {stats.deceased} · Liệt sỹ: {stats.martyrs_count}
        </p>
      </div>

      {stats.martyrs.length > 0 && (
        <section className="mt-4">
          <h2 className="font-serif-vn text-base font-bold text-[#7A1116]">
            I. VINH DANH LIỆT SỸ DÒNG HỌ ({stats.martyrs.length})
          </h2>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {stats.martyrs.map((m) => (
              <li key={m.id}>
                <strong>{m.full_name}</strong> — Đời {m.generation} ({m.birth_date || '?'} –{' '}
                {m.death_date || '?'}) {m.lunar_death_date ? `· Giỗ ${m.lunar_death_date} ÂL` : ''}{' '}
                {m.awards ? `· ${m.awards}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      {memorials.length > 0 && (
        <section className="mt-4">
          <h2 className="font-serif-vn text-base font-bold text-[#7A1116]">
            II. LỊCH GIỖ ÂM LỊCH TRONG NĂM ({memorials.length})
          </h2>
          <table className="mt-1 w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-black bg-stone-100">
                <th className="p-1.5 text-left">Ngày ÂL</th>
                <th className="p-1.5 text-left">Họ và tên</th>
                <th className="p-1.5 text-left">Đời</th>
                <th className="p-1.5 text-left">Phối ngẫu</th>
                <th className="p-1.5 text-left">DL sắp tới</th>
              </tr>
            </thead>
            <tbody>
              {memorials.map((item) => (
                <tr key={item.member_id} className="border-b border-stone-300">
                  <td className="p-1.5 font-bold">{item.lunar_date} ÂL</td>
                  <td className="p-1.5 font-semibold">{item.full_name}</td>
                  <td className="p-1.5">Đời {item.generation}</td>
                  <td className="p-1.5">{item.spouse_name || '—'}</td>
                  <td className="p-1.5">{item.next_solar_date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="mt-5">
        <h2 className="font-serif-vn text-base font-bold text-[#7A1116]">
          III. DANH SÁCH THÀNH VIÊN THEO TỪNG THẾ HỆ
        </h2>
        {generations.map((g) => (
          <div key={g} className="mt-3">
            <h3 className="bg-stone-100 px-2 py-1 text-xs font-extrabold">
              ĐỜI THỨ {g} ({grouped.get(g)!.length} người)
            </h3>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-stone-400 text-left">
                  <th className="p-1">Mã</th>
                  <th className="p-1">Họ và tên</th>
                  <th className="p-1">Sinh – Mất</th>
                  <th className="p-1">Bố / Phối ngẫu</th>
                  <th className="p-1">Ghi chú / Nghề nghiệp</th>
                </tr>
              </thead>
              <tbody>
                {grouped.get(g)!.map((m) => {
                  const father = m.father_id ? byId.get(m.father_id)?.full_name : '';
                  const spouse = m.spouse_id ? byId.get(m.spouse_id)?.full_name : '';
                  return (
                    <tr key={m.id} className="border-b border-stone-200">
                      <td className="p-1 font-mono">{m.id}</td>
                      <td className="p-1 font-bold">
                        {m.full_name}
                        {m.taboo_name ? ` (${m.taboo_name})` : ''}
                      </td>
                      <td className="p-1">
                        {m.birth_date || '?'}
                        {m.status === 'deceased' ? ` – ${m.death_date || 'Khuất'}` : ''}
                        {m.lunar_death_date ? ` (${m.lunar_death_date} ÂL)` : ''}
                      </td>
                      <td className="p-1">
                        {father ? `Con ông ${father}` : spouse ? `Phối ngẫu: ${spouse}` : '—'}
                      </td>
                      <td className="p-1">{m.occupation || m.husband_family_info || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </section>
    </article>
  );
};
