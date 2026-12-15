import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronRight, GitFork, Search, Sparkles } from 'lucide-react';
import { calculateKinship } from '@shared/kinship';
import { normalizeVietnamese } from '@shared/taboo';
import type { Member } from '@shared/types';
import { ModalDialog } from './ModalDialog';

interface KinshipModalProps {
  open: boolean;
  members: Member[];
  initialMemberAId?: string | null;
  onClose: () => void;
  onJumpToMember: (id: string) => void;
}

export const KinshipModal: React.FC<KinshipModalProps> = ({
  open,
  members,
  initialMemberAId,
  onClose,
  onJumpToMember,
}) => {
  const [memberAId, setMemberAId] = useState<string>('');
  const [memberBId, setMemberBId] = useState<string>('');

  useEffect(() => {
    if (!open || members.length < 2) return;
    setMemberAId((prev) => {
      if (initialMemberAId && members.some((m) => m.id === initialMemberAId)) return initialMemberAId;
      if (prev && members.some((m) => m.id === prev)) return prev;
      return members.find((m) => m.id === 'D6_003')?.id ?? members[0].id;
    });
    setMemberBId((prev) => {
      if (prev && members.some((m) => m.id === prev)) return prev;
      return members.find((m) => m.id === 'D5_004')?.id ?? members[Math.min(1, members.length - 1)].id;
    });
  }, [open, initialMemberAId, members]);

  const result = useMemo(() => {
    if (!memberAId || !memberBId) return null;
    return calculateKinship(members, memberAId, memberBId);
  }, [members, memberAId, memberBId]);

  const handleSwap = () => {
    setMemberAId(memberBId);
    setMemberBId(memberAId);
  };

  // Quick demo pairs matching Video 2 examples (only shown if those seeded IDs exist)
  const quickPresets = useMemo(() => {
    const byId = new Set(members.map((m) => m.id));
    const list: { label: string; a: string; b: string }[] = [];
    if (byId.has('D6_003') && byId.has('D6_001')) {
      list.push({ label: 'Anh em ruột (Hán ↔ Khỏi)', a: 'D6_003', b: 'D6_001' });
    }
    if (byId.has('D6_003') && byId.has('D6_006')) {
      list.push({ label: 'Anh em họ (Hán ↔ Hữu)', a: 'D6_003', b: 'D6_006' });
    }
    if (byId.has('D6_001') && byId.has('D5_004')) {
      list.push({ label: 'Cháu — Thím (Khỏi ↔ Bà Thu)', a: 'D6_001', b: 'D5_004' });
    }
    if (byId.has('D6_006') && byId.has('D5_001')) {
      list.push({ label: 'Cháu — Bác (Hữu ↔ Ông Quang)', a: 'D6_006', b: 'D5_001' });
    }
    return list;
  }, [members]);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      variant="vermilion"
      title="Tra Cứu Danh Xưng Vai Vế Tự Động"
      subtitle="Tính toán xưng hô 2 chiều theo Đời, Chi nhánh, Vai trên (Chú vs Bác) & Quan hệ Dâu/Rể"
      icon={<GitFork className="h-5 w-5" />}
      maxWidthClass="w-[min(95vw,760px)]"
    >
      <div className="space-y-4">
        {/* Quick presets */}
        {quickPresets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-semibold text-[#7A6355]">Ví dụ nhanh:</span>
            {quickPresets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setMemberAId(p.a);
                  setMemberBId(p.b);
                }}
                className="rounded-full border border-[#DFCEB2] bg-[#FFF8EB] px-2.5 py-0.5 font-semibold text-[#7A1116] transition hover:border-[#B8860B] hover:bg-[#FDECC8]"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {/* Dual Searchable Member Pickers */}
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_auto_1fr]">
          <MemberSearchSelect
            label="Thành viên thứ nhất (A)"
            members={members}
            selectedId={memberAId}
            onSelect={setMemberAId}
          />

          <button
            type="button"
            onClick={handleSwap}
            className="mx-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37] bg-[#FFF7E2] px-3 py-2 text-xs font-bold text-[#8B1A1F] shadow-xs transition hover:bg-[#FDECC8]"
            title="Đổi chiều A ↔ B"
          >
            <ArrowLeftRight className="h-4 w-4" />
            <span className="md:hidden">Đổi chiều A ↔ B</span>
          </button>

          <MemberSearchSelect
            label="Thành viên thứ hai (B)"
            members={members}
            selectedId={memberBId}
            onSelect={setMemberBId}
          />
        </div>

        {/* Bidirectional Result Cards (Video 2 Style) */}
        {result && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border-2 border-[#D4AF37]/80 bg-gradient-to-br from-[#FFFDF7] to-[#FEF4DC] p-4 text-center shadow-sm">
                <p className="text-xs font-semibold text-[#7A6355]">
                  <strong className="text-[#2C1810]">{result.personA.full_name}</strong> gọi{' '}
                  <strong className="text-[#2C1810]">{result.personB.full_name}</strong> là:
                </p>
                <p className="mt-2 font-serif-vn text-2xl font-extrabold text-[#B91C1C]">
                  {result.aCallsB}
                </p>
                <p className="mt-1 text-[11px] text-[#7A5438]">
                  Đời {result.personA.generation} → Đời {result.personB.generation}
                </p>
              </div>

              <div className="rounded-2xl border-2 border-[#B91C1C]/35 bg-gradient-to-br from-[#FFFDF7] to-[#FDEEEC] p-4 text-center shadow-sm">
                <p className="text-xs font-semibold text-[#7A6355]">
                  <strong className="text-[#2C1810]">{result.personB.full_name}</strong> gọi{' '}
                  <strong className="text-[#2C1810]">{result.personA.full_name}</strong> là:
                </p>
                <p className="mt-2 font-serif-vn text-2xl font-extrabold text-[#7A1116]">
                  {result.bCallsA}
                </p>
                <p className="mt-1 text-[11px] text-[#7A5438]">
                  Đời {result.personB.generation} → Đời {result.personA.generation}
                </p>
              </div>
            </div>

            {/* Explanation Box */}
            <div className="rounded-xl border border-[#E5D8C2] bg-white p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-[#7A1116]">
                <Sparkles className="h-4 w-4 text-amber-600" />
                Giải thích vai vế
              </p>
              <p className="mt-1 leading-relaxed text-[#3D2418]">{result.detailExplanation}</p>
            </div>

            {/* Lineage Path Visualization (Chuỗi phả hệ — Video 2) */}
            <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF4E8] p-3.5">
              <p className="mb-2.5 text-xs font-bold tracking-wide text-[#7A1116] uppercase">
                Chuỗi phả hệ liên kết ({result.path.length} bước)
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {result.path.map((step, idx) => {
                  const isLca = result.commonAncestor?.id === step.member_id;
                  return (
                    <React.Fragment key={`${step.member_id}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onJumpToMember(step.member_id);
                        }}
                        className={`rounded-xl border px-2.5 py-1.5 text-left transition ${
                          isLca
                            ? 'border-[#D4AF37] bg-[#7A1116] text-[#FDE68A] shadow-xs'
                            : 'border-[#DFCEB2] bg-white text-[#2C1810] hover:border-[#8B1A1F]'
                        }`}
                      >
                        <p className="text-[11px] font-bold leading-tight">{step.full_name}</p>
                        <p
                          className={`text-[10px] ${
                            isLca ? 'text-[#FDECC8]/90' : 'text-[#7A6355]'
                          }`}
                        >
                          Đời {step.generation} · {step.relation_label}
                        </p>
                      </button>
                      {idx < result.path.length - 1 && (
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#B8860B]" />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
};

const MemberSearchSelect: React.FC<{
  label: string;
  members: Member[];
  selectedId: string;
  onSelect: (id: string) => void;
}> = ({ label, members, selectedId, onSelect }) => {
  const [filter, setFilter] = useState('');

  const filtered = useMemo(() => {
    const q = filter.trim();
    if (!q) return members;
    const norm = normalizeVietnamese(q);
    return members.filter(
      (m) =>
        normalizeVietnamese(m.full_name).includes(norm) ||
        m.id.toLowerCase().includes(q.toLowerCase()) ||
        m.birth_date.includes(q)
    );
  }, [members, filter]);

  return (
    <div className="space-y-1.5 rounded-xl border border-[#DFCEB2] bg-white p-3">
      <label className="block text-xs font-bold text-[#7A1116]">{label}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9E8878]" />
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Lọc nhanh theo tên, năm sinh..."
          className="gp-input py-1.5 pl-8 text-xs"
        />
      </div>
      <select
        value={selectedId}
        onChange={(e) => onSelect(e.target.value)}
        className="gp-input text-xs font-semibold"
      >
        {filtered.map((m) => (
          <option key={m.id} value={m.id}>
            {m.full_name} (Đời {m.generation}
            {m.birth_date ? ` • ${m.birth_date}` : ''} • {m.id})
          </option>
        ))}
      </select>
    </div>
  );
};
