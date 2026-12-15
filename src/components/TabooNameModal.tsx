import React, { useMemo, useState } from 'react';
import { AlertTriangle, BookOpenCheck, CheckCircle2, ShieldAlert } from 'lucide-react';
import { checkTabooName } from '@shared/taboo';
import type { Member } from '@shared/types';
import { ModalDialog } from './ModalDialog';

interface TabooNameModalProps {
  open: boolean;
  members: Member[];
  onClose: () => void;
  onJumpToMember: (id: string) => void;
}

export const TabooNameModal: React.FC<TabooNameModalProps> = ({
  open,
  members,
  onClose,
  onJumpToMember,
}) => {
  const [proposedName, setProposedName] = useState('');
  const [parentId, setParentId] = useState<string>('');

  const eligibleParents = useMemo(
    () =>
      [...members]
        .filter((m) => m.generation >= 4)
        .sort((a, b) => b.generation - a.generation || a.full_name.localeCompare(b.full_name, 'vi')),
    [members]
  );

  const result = useMemo(() => {
    if (!proposedName.trim()) return null;
    return checkTabooName(members, proposedName, parentId || null);
  }, [members, proposedName, parentId]);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Tra Cứu Tránh Phạm Húy Khi Đặt Tên"
      subtitle="Đối chiếu tên dự định đặt cho con cháu với Tên húy, Tên tự/hiệu và tên thật của các bậc tiền bối"
      icon={<BookOpenCheck className="h-5 w-5" />}
      maxWidthClass="w-[min(95vw,680px)]"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="taboo-name-input" className="mb-1 block text-xs font-bold text-[#4A2511]">
              Tên dự định đặt cho cháu *
            </label>
            <input
              id="taboo-name-input"
              type="text"
              autoFocus
              value={proposedName}
              onChange={(e) => setProposedName(e.target.value)}
              placeholder="VD: Nguyễn Minh Trực, Nguyễn Gia Khánh..."
              className="gp-input"
            />
          </div>

          <div>
            <label htmlFor="taboo-parent-select" className="mb-1 block text-xs font-bold text-[#4A2511]">
              Con của (tùy chọn — giúp ưu tiên xét Trực hệ)
            </label>
            <select
              id="taboo-parent-select"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="gp-input"
            >
              <option value="">-- Xét chung toàn dòng họ --</option>
              {eligibleParents.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} (Đời {m.generation} · {m.branch_name})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick test examples */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-semibold text-[#7A6355]">Thử nhanh:</span>
          {['Nguyễn Minh Trực', 'Nguyễn Hoàng Tâm', 'Nguyễn Gia Khánh', 'Nguyễn Ngọc Khang'].map(
            (sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setProposedName(sample)}
                className="rounded-full border border-[#DFCEB2] bg-[#FFF8EB] px-2.5 py-0.5 font-semibold text-[#7A1116] hover:bg-[#FDECC8]"
              >
                {sample}
              </button>
            )
          )}
        </div>

        {/* Live Result Panel */}
        {!result ? (
          <div className="rounded-xl border border-dashed border-[#DFCEB2] bg-white p-6 text-center text-xs text-[#7A6355]">
            Nhập họ tên đầy đủ hoặc tên chính dự định đặt để hệ thống đối chiếu ngay với{' '}
            <strong>{members.length}</strong> hồ sơ trong gia phả.
          </div>
        ) : (
          <div className="space-y-3">
            <div
              className={`flex items-start gap-3 rounded-2xl border-2 p-4 ${
                result.overallStatus === 'danger'
                  ? 'border-red-400 bg-red-50 text-red-950'
                  : result.overallStatus === 'warning'
                  ? 'border-amber-400 bg-amber-50 text-amber-950'
                  : 'border-emerald-400 bg-emerald-50 text-emerald-950'
              }`}
            >
              {result.overallStatus === 'danger' ? (
                <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
              ) : result.overallStatus === 'warning' ? (
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
              )}
              <div>
                <p className="font-serif-vn text-sm font-extrabold">
                  {result.overallStatus === 'danger'
                    ? 'Cảnh báo: Có dấu hiệu Phạm Húy Nặng!'
                    : result.overallStatus === 'warning'
                    ? 'Lưu ý: Trùng / gần trùng tên bậc tiền bối'
                    : 'An toàn — Không phát hiện phạm húy'}
                </p>
                <p className="mt-1 text-xs leading-relaxed">{result.summary}</p>
              </div>
            </div>

            {result.matches.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold tracking-wide text-[#7A1116] uppercase">
                  Chi tiết các mục trùng khớp ({result.matches.length})
                </p>
                <ul className="space-y-2">
                  {result.matches.map((match, idx) => (
                    <li
                      key={`${match.member.id}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5D8C2] bg-white p-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                              match.severity === 'high'
                                ? 'bg-red-100 text-red-800'
                                : match.severity === 'medium'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-stone-100 text-stone-700'
                            }`}
                          >
                            {match.severity === 'high'
                              ? 'Phạm húy nặng'
                              : match.severity === 'medium'
                              ? 'Cần cân nhắc'
                              : 'Gần âm / Đời gần'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onJumpToMember(match.member.id);
                            }}
                            className="font-serif-vn font-bold text-[#7A1116] hover:underline"
                          >
                            {match.member.full_name} (Đời {match.member.generation})
                          </button>
                          {match.isDirectAncestor && (
                            <span className="rounded bg-[#7A1116] px-1.5 py-0.5 text-[10px] font-bold text-[#FDE68A]">
                              Trực hệ
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[#4A2511]">{match.reason}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
