import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  FileSpreadsheet,
  GitBranch,
  Inbox,
  RefreshCcw,
  Save,
  Settings,
  ShieldCheck,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { generateNextMemberId } from '@shared/stats';
import type { ClanSettings, Member, Proposal } from '@shared/types';
import { api } from '@/api/client';
import { ModalDialog } from './ModalDialog';

export type AdminTab = 'fifo' | 'editor' | 'import_export' | 'settings';

export interface AdminEditorPreset {
  mode: 'create' | 'edit' | 'add_child' | 'add_spouse' | 'link';
  member?: Member;
}

interface AdminModalProps {
  open: boolean;
  initialTab: AdminTab;
  editorPreset: AdminEditorPreset | null;
  members: Member[];
  settings: ClanSettings;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminModal: React.FC<AdminModalProps> = ({
  open,
  initialTab,
  editorPreset,
  members,
  settings,
  onClose,
  onRefresh,
  onToast,
}) => {
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [pendingProposals, setPendingProposals] = useState<Proposal[]>([]);
  const [historyProposals, setHistoryProposals] = useState<Proposal[]>([]);
  const [loadingProposals, setLoadingProposals] = useState(false);

  // Direct Member Editor State
  const [editMode, setEditMode] = useState<'create' | 'edit'>('create');
  const [selectedEditId, setSelectedEditId] = useState<string>('');
  const [formState, setFormState] = useState<Partial<Member>>({});
  const [savingMember, setSavingMember] = useState(false);

  // Branch Linking State (Nối nhánh)
  const [linkMemberId, setLinkMemberId] = useState('');
  const [linkFatherId, setLinkFatherId] = useState('');
  const [linkMotherId, setLinkMotherId] = useState('');
  const [linkSpouseId, setLinkSpouseId] = useState('');

  // Import/Export State
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const jsonFileRef = useRef<HTMLInputElement>(null);
  const csvFileRef = useRef<HTMLInputElement>(null);

  // Clan Settings State
  const [clanName, setClanName] = useState(settings.clan_name);
  const [clanSubtitle, setClanSubtitle] = useState(settings.clan_subtitle);
  const [scrollMotto, setScrollMotto] = useState(settings.scroll_motto);
  const [hometown, setHometown] = useState(settings.hometown);
  const [ancestralHall, setAncestralHall] = useState(settings.ancestral_hall);
  const [newMemberPwd, setNewMemberPwd] = useState('');
  const [newAdminPwd, setNewAdminPwd] = useState('');

  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const loadProposals = async () => {
    setLoadingProposals(true);
    try {
      const res = await api.listProposals();
      setPendingProposals(res.pending);
      setHistoryProposals(res.history);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không tải được hàng chờ đề xuất.', 'error');
    } finally {
      setLoadingProposals(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    loadProposals();
    setClanName(settings.clan_name);
    setClanSubtitle(settings.clan_subtitle);
    setScrollMotto(settings.scroll_motto);
    setHometown(settings.hometown);
    setAncestralHall(settings.ancestral_hall);
    setNewMemberPwd('');
    setNewAdminPwd('');
  }, [open, initialTab, settings]);

  useEffect(() => {
    if (!open) return;
    if (editorPreset?.mode === 'edit' && editorPreset.member) {
      setEditMode('edit');
      setSelectedEditId(editorPreset.member.id);
      setFormState({ ...editorPreset.member });
    } else if (editorPreset?.mode === 'add_child' && editorPreset.member) {
      const p = editorPreset.member;
      const gen = p.generation + 1;
      const sp = members.find((x) => x.spouse_id === p.id || x.id === p.spouse_id);
      const kids = members.filter((x) => x.father_id === p.id || x.mother_id === p.id).length;
      setEditMode('create');
      setSelectedEditId('');
      setFormState({
        id: generateNextMemberId(members, gen),
        full_name: '',
        gender: 'male',
        member_type: 'xuat_dinh',
        generation: gen,
        branch_name: p.branch_name,
        child_order: kids + 1,
        is_eldest: kids === 0 ? 1 : 0,
        status: 'alive',
        father_id: p.gender === 'male' ? p.id : sp?.id ?? null,
        mother_id: p.gender === 'female' ? p.id : sp?.id ?? null,
        address: p.address,
      });
    } else if (editorPreset?.mode === 'add_spouse' && editorPreset.member) {
      const p = editorPreset.member;
      const g = p.gender === 'male' ? 'female' : 'male';
      setEditMode('create');
      setSelectedEditId('');
      setFormState({
        id: generateNextMemberId(members, p.generation),
        full_name: '',
        gender: g,
        member_type: g === 'female' ? 'vo_dau' : 'chong_re',
        generation: p.generation,
        branch_name: p.branch_name,
        child_order: 1,
        status: 'alive',
        spouse_id: p.id,
        address: p.address,
      });
    } else {
      setEditMode('create');
      setSelectedEditId('');
      setFormState({
        id: generateNextMemberId(members, 6),
        full_name: '',
        gender: 'male',
        member_type: 'xuat_dinh',
        generation: 6,
        branch_name: 'Chi 1 (Trưởng)',
        child_order: 1,
        status: 'alive',
      });
    }

    if (members.length > 0 && !linkMemberId) {
      const first = members[members.length - 1];
      setLinkMemberId(first.id);
      setLinkFatherId(first.father_id ?? '');
      setLinkMotherId(first.mother_id ?? '');
      setLinkSpouseId(first.spouse_id ?? '');
    }
  }, [open, editorPreset, members]);

  const handleApprove = async (p: Proposal) => {
    try {
      await api.approveProposal(p.id);
      await onRefresh();
      await loadProposals();
      onToast(`Đã duyệt và áp dụng đề xuất #${p.id} thành công!`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lỗi khi duyệt đề xuất.', 'error');
    }
  };

  const handleReject = async (p: Proposal) => {
    try {
      await api.rejectProposal(p.id, 'Ban Quản Trị không phê duyệt sau khi đối chiếu');
      await onRefresh();
      await loadProposals();
      onToast(`Đã từ chối đề xuất #${p.id}.`, 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lỗi khi từ chối đề xuất.', 'error');
    }
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMember(true);
    try {
      const payload = {
        ...formState,
        full_name: (formState.full_name ?? '').trim().toUpperCase(),
      };
      if (editMode === 'edit' && selectedEditId) {
        await api.updateMember(selectedEditId, payload);
        onToast(`Đã cập nhật hồ sơ ${payload.full_name}`, 'success');
      } else {
        await api.createMember(payload);
        onToast(`Đã thêm thành viên ${payload.full_name} vào phả đồ!`, 'success');
      }
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu thành viên.', 'error');
    } finally {
      setSavingMember(false);
    }
  };

  const handleLinkBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkMemberId) return;
    try {
      const res = await api.linkMember(linkMemberId, {
        father_id: linkFatherId || null,
        mother_id: linkMotherId || null,
        spouse_id: linkSpouseId || null,
      });
      await onRefresh();
      onToast(
        `Nối nhánh thành công cho ${byId.get(linkMemberId)?.full_name ?? linkMemberId} (Đời ${res.newGeneration})!`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lỗi nối nhánh.', 'error');
    }
  };

  const handleUploadJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.importJson(parsed, importMode);
      await onRefresh();
      onToast(`Nhập JSON thành công: ${res.imported} thành viên!`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Tệp JSON không hợp lệ.', 'error');
    }
  };

  const handleUploadCsv = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const res = await api.importCsv(text, importMode);
      await onRefresh();
      onToast(`Nhập CSV thành công: ${res.imported} thành viên!`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Tệp CSV không hợp lệ.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateSettings({
        clan_name: clanName,
        clan_subtitle: clanSubtitle,
        scroll_motto: scrollMotto,
        hometown,
        ancestral_hall: ancestralHall,
        new_member_password: newMemberPwd || undefined,
        new_admin_password: newAdminPwd || undefined,
      });
      await onRefresh();
      setNewMemberPwd('');
      setNewAdminPwd('');
      onToast('Đã lưu cài đặt dòng họ & đồng bộ thời gian thực!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lỗi lưu cài đặt.', 'error');
    }
  };

  const handleResetDemo = async () => {
    try {
      await api.resetDemo();
      await onRefresh();
      await loadProposals();
      onToast('Đã khôi phục toàn bộ dữ liệu mẫu ban đầu!', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể khôi phục dữ liệu mẫu.', 'error');
    }
  };

  const actionLabel: Record<Proposal['action_type'], string> = {
    update_member: 'Đề xuất sửa thông tin',
    add_child: 'Đề xuất thêm con mới',
    add_spouse: 'Đề xuất thêm vợ/chồng',
    delete_member: 'Đề xuất xóa hồ sơ',
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Trung Tâm Quản Trị Gia Phả (Admin)"
      subtitle="Duyệt đề xuất theo thứ tự FIFO · Thêm/Sửa & Nối nhánh · Xuất/Nhập CSV-JSON · Cài đặt Dòng họ"
      icon={<ShieldCheck className="h-5 w-5" />}
      maxWidthClass="w-[min(96vw,920px)]"
    >
      <div className="space-y-4">
        {/* Tabs Navigation */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#E5D8C2] pb-2.5">
          <TabBtn
            active={tab === 'fifo'}
            onClick={() => setTab('fifo')}
            icon={<Inbox className="h-3.5 w-3.5" />}
            label={`Hàng chờ FIFO (${pendingProposals.length})`}
          />
          <TabBtn
            active={tab === 'editor'}
            onClick={() => setTab('editor')}
            icon={<UserPlus className="h-3.5 w-3.5" />}
            label="Thêm / Sửa & Nối nhánh"
          />
          <TabBtn
            active={tab === 'import_export'}
            onClick={() => setTab('import_export')}
            icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
            label="Xuất / Nhập CSV - JSON"
          />
          <TabBtn
            active={tab === 'settings'}
            onClick={() => setTab('settings')}
            icon={<Settings className="h-3.5 w-3.5" />}
            label="Cài đặt Dòng họ"
          />
        </div>

        {/* TAB 1: FIFO APPROVAL QUEUE */}
        {tab === 'fifo' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#5C4435]">
                Hàng chờ được sắp xếp nghiêm ngặt theo nguyên tắc <strong>FIFO (Gửi trước — Duyệt trước)</strong>:
              </p>
              <button
                type="button"
                onClick={loadProposals}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DFCEB2] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7A1116] hover:bg-[#FAF1E2]"
              >
                <RefreshCcw className="h-3 w-3" /> Làm mới
              </button>
            </div>

            {loadingProposals ? (
              <p className="py-6 text-center text-xs text-[#7A6355]">Đang tải danh sách đề xuất...</p>
            ) : pendingProposals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#DFCEB2] bg-white p-8 text-center text-xs text-[#7A6355]">
                Hiện không có đề xuất nào đang chờ duyệt. Mọi đóng góp mới từ Thành viên sẽ tự động xuất hiện tại đây!
              </div>
            ) : (
              <ul className="space-y-3">
                {pendingProposals.map((p, idx) => {
                  const target = p.target_member_id ? byId.get(p.target_member_id) : null;
                  let payload: Record<string, unknown> = {};
                  try {
                    payload = JSON.parse(p.payload_json || '{}');
                  } catch {
                    // ignore
                  }
                  return (
                    <li
                      key={p.id}
                      className={`rounded-xl border-2 p-4 shadow-xs ${
                        idx === 0
                          ? 'border-[#D4AF37] bg-gradient-to-br from-[#FFFDF7] to-[#FEF7E4]'
                          : 'border-[#E6DAC4] bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-[#7A1116] px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#FDE68A]">
                              FIFO #{idx + 1} (ID:{p.id})
                            </span>
                            <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                              {actionLabel[p.action_type]}
                            </span>
                            {target && (
                              <span className="text-xs font-bold text-[#7A1116]">
                                → {target.full_name} ({target.id})
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-[#4A2511]">
                            Người gửi: <strong>{p.proposer_name}</strong> · SĐT:{' '}
                            <strong>{p.proposer_contact}</strong> · Vai trò: {p.proposer_relation}
                          </p>
                          {p.reason && (
                            <p className="mt-0.5 text-xs italic text-[#6B5446]">“{p.reason}”</p>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#7A6355]">
                          <Clock className="h-3 w-3" />
                          {new Date(p.created_at).toLocaleString('vi-VN')}
                        </span>
                      </div>

                      {/* Diff / Payload Preview */}
                      <div className="mt-3 rounded-lg border border-[#EAE0CE] bg-[#FAF6EE] p-2.5 text-xs">
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {Object.entries(payload)
                            .filter(([, v]) => v !== '' && v !== null && v !== undefined)
                            .map(([k, v]) => {
                              const oldVal = target ? (target as unknown as Record<string, unknown>)[k] : undefined;
                              const changed = p.action_type === 'update_member' && oldVal !== undefined && String(oldVal) !== String(v);
                              return (
                                <div key={k} className="break-words">
                                  <span className="font-mono text-[11px] text-[#7A6355]">{k}:</span>{' '}
                                  {changed && oldVal ? (
                                    <>
                                      <span className="text-red-700 line-through">{String(oldVal)}</span>
                                      <span className="mx-1">→</span>
                                      <strong className="text-emerald-800">{String(v)}</strong>
                                    </>
                                  ) : (
                                    <strong className="text-[#2C1810]">{String(v)}</strong>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleReject(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
                        >
                          <X className="h-3.5 w-3.5" /> Từ chối
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApprove(p)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" /> Phê duyệt &amp; Áp dụng
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {historyProposals.length > 0 && (
              <div className="pt-2">
                <h3 className="mb-2 text-xs font-bold tracking-wide text-[#7A6355] uppercase">
                  Lịch sử đã xử lý gần đây ({historyProposals.length})
                </h3>
                <ul className="max-h-40 space-y-1.5 overflow-y-auto text-xs">
                  {historyProposals.map((h) => (
                    <li
                      key={h.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAE0CE] bg-white px-3 py-1.5"
                    >
                      <span>
                        <span
                          className={`mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            h.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {h.status === 'approved' ? 'Đã duyệt' : 'Từ chối'}
                        </span>
                        <strong>#{h.id}</strong> — {h.proposer_name} ({actionLabel[h.action_type]})
                      </span>
                      <span className="text-[11px] text-[#7A6355]">
                        {h.reviewed_at ? new Date(h.reviewed_at).toLocaleString('vi-VN') : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: DIRECT EDITOR & BRANCH LINKING (NỐI NHÁNH) */}
        {tab === 'editor' && (
          <div className="space-y-5">
            {/* Switch Create vs Edit Existing */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DFCEB2] bg-[#FAF4E8] p-3">
              <button
                type="button"
                onClick={() => {
                  setEditMode('create');
                  setSelectedEditId('');
                  setFormState({
                    id: generateNextMemberId(members, 6),
                    full_name: '',
                    gender: 'male',
                    member_type: 'xuat_dinh',
                    generation: 6,
                    branch_name: 'Chi 1 (Trưởng)',
                    child_order: 1,
                    status: 'alive',
                  });
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  editMode === 'create'
                    ? 'bg-[#8B1A1F] text-[#FDE68A]'
                    : 'border border-[#DFCEB2] bg-white text-[#5C4435]'
                }`}
              >
                + Thêm thành viên mới
              </button>

              <div className="flex flex-1 items-center gap-2">
                <span className="text-xs font-semibold text-[#6B5446]">Hoặc chọn để sửa:</span>
                <select
                  value={selectedEditId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedEditId(id);
                    const found = byId.get(id);
                    if (found) {
                      setEditMode('edit');
                      setFormState({ ...found });
                    }
                  }}
                  className="gp-input max-w-sm text-xs"
                >
                  <option value="">-- Chọn thành viên cần chỉnh sửa --</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} (Đời {m.generation} • {m.id})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Direct Member Form */}
            <form onSubmit={handleSaveMember} className="space-y-3 rounded-xl border border-[#E5D8C2] bg-white p-4">
              <h3 className="font-serif-vn text-sm font-extrabold text-[#7A1116]">
                {editMode === 'edit' ? `Chỉnh sửa hồ sơ: ${formState.full_name}` : 'Thêm mới thành viên trực tiếp'}
              </h3>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Mã ID</label>
                  <input
                    type="text"
                    readOnly={editMode === 'edit'}
                    value={formState.id ?? ''}
                    onChange={(e) => setFormState({ ...formState, id: e.target.value })}
                    className="gp-input font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold">Họ và tên *</label>
                  <input
                    type="text"
                    required
                    value={formState.full_name ?? ''}
                    onChange={(e) => setFormState({ ...formState, full_name: e.target.value })}
                    className="gp-input text-xs font-bold uppercase"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold">Tên húy / Hiệu</label>
                  <input
                    type="text"
                    value={formState.taboo_name ?? ''}
                    onChange={(e) => setFormState({ ...formState, taboo_name: e.target.value })}
                    className="gp-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Phân loại</label>
                  <select
                    value={formState.member_type ?? 'xuat_dinh'}
                    onChange={(e) => {
                      const mt = e.target.value as Member['member_type'];
                      setFormState({
                        ...formState,
                        member_type: mt,
                        gender: mt === 'xuat_dinh' || mt === 'chong_re' ? 'male' : 'female',
                      });
                    }}
                    className="gp-input text-xs"
                  >
                    <option value="xuat_dinh">Xuất đinh (Con trai)</option>
                    <option value="con_gai">Con gái nội tộc</option>
                    <option value="vo_dau">Vợ / Dâu</option>
                    <option value="chong_re">Chồng / Rể</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Đời thứ</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={formState.generation ?? 1}
                    onChange={(e) => setFormState({ ...formState, generation: Number(e.target.value) })}
                    className="gp-input text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold">Chi nhánh</label>
                  <input
                    type="text"
                    value={formState.branch_name ?? ''}
                    onChange={(e) => setFormState({ ...formState, branch_name: e.target.value })}
                    className="gp-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Thứ tự con</label>
                  <input
                    type="number"
                    min={1}
                    value={formState.child_order ?? 1}
                    onChange={(e) => setFormState({ ...formState, child_order: Number(e.target.value) })}
                    className="gp-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Trạng thái</label>
                  <select
                    value={formState.status ?? 'alive'}
                    onChange={(e) => setFormState({ ...formState, status: e.target.value as 'alive' | 'deceased' })}
                    className="gp-input text-xs"
                  >
                    <option value="alive">Còn sống</option>
                    <option value="deceased">Đã khuất</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold">Năm / Ngày sinh</label>
                  <input
                    type="text"
                    value={formState.birth_date ?? ''}
                    onChange={(e) => setFormState({ ...formState, birth_date: e.target.value })}
                    className="gp-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Năm / Ngày mất</label>
                  <input
                    type="text"
                    value={formState.death_date ?? ''}
                    onChange={(e) => setFormState({ ...formState, death_date: e.target.value })}
                    className="gp-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Ngày giỗ Âm lịch (DD/MM)</label>
                  <input
                    type="text"
                    value={formState.lunar_death_date ?? ''}
                    onChange={(e) => setFormState({ ...formState, lunar_death_date: e.target.value })}
                    placeholder="VD: 15/08"
                    className="gp-input text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold">Bố (Cha)</label>
                  <select
                    value={formState.father_id ?? ''}
                    onChange={(e) => setFormState({ ...formState, father_id: e.target.value || null })}
                    className="gp-input text-xs"
                  >
                    <option value="">-- Không --</option>
                    {members
                      .filter((m) => m.gender === 'male' && m.id !== formState.id)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} (Đ{m.generation} • {m.id})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Mẹ</label>
                  <select
                    value={formState.mother_id ?? ''}
                    onChange={(e) => setFormState({ ...formState, mother_id: e.target.value || null })}
                    className="gp-input text-xs"
                  >
                    <option value="">-- Không --</option>
                    {members
                      .filter((m) => m.gender === 'female' && m.id !== formState.id)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} (Đ{m.generation} • {m.id})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Vợ / Chồng</label>
                  <select
                    value={formState.spouse_id ?? ''}
                    onChange={(e) => setFormState({ ...formState, spouse_id: e.target.value || null })}
                    className="gp-input text-xs"
                  >
                    <option value="">-- Không --</option>
                    {members
                      .filter((m) => m.id !== formState.id)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} (Đ{m.generation} • {m.id})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold">Nghề nghiệp</label>
                  <input
                    type="text"
                    value={formState.occupation ?? ''}
                    onChange={(e) => setFormState({ ...formState, occupation: e.target.value })}
                    className="gp-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Nơi công tác</label>
                  <input
                    type="text"
                    value={formState.workplace ?? ''}
                    onChange={(e) => setFormState({ ...formState, workplace: e.target.value })}
                    className="gp-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Số điện thoại</label>
                  <input
                    type="text"
                    value={formState.phone ?? ''}
                    onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                    className="gp-input text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold">Địa chỉ / Nguyên quán</label>
                  <input
                    type="text"
                    value={formState.address ?? ''}
                    onChange={(e) => setFormState({ ...formState, address: e.target.value })}
                    className="gp-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Học vị / Học hàm</label>
                  <input
                    type="text"
                    value={formState.academic_degree ?? ''}
                    onChange={(e) => setFormState({ ...formState, academic_degree: e.target.value })}
                    className="gp-input text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-xs">
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#7A1116]">
                  <input
                    type="checkbox"
                    checked={Boolean(formState.is_eldest)}
                    onChange={(e) => setFormState({ ...formState, is_eldest: e.target.checked ? 1 : 0 })}
                  />
                  Con trưởng / Đích tôn (Khung viền vàng)
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-rose-700">
                  <input
                    type="checkbox"
                    checked={Boolean(formState.is_martyr)}
                    onChange={(e) => setFormState({ ...formState, is_martyr: e.target.checked ? 1 : 0 })}
                  />
                  Liệt sỹ (★ Tổ quốc Ghi công)
                </label>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold">Ký ức &amp; Tiểu sử</label>
                <textarea
                  rows={2}
                  value={formState.biography ?? ''}
                  onChange={(e) => setFormState({ ...formState, biography: e.target.value })}
                  className="gp-input text-xs"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingMember}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1A1F] px-5 py-2 text-xs font-bold text-[#FDE68A] hover:bg-[#A61C24]"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingMember ? 'Đang lưu...' : editMode === 'edit' ? 'Lưu thay đổi' : 'Thêm vào gia phả'}</span>
                </button>
              </div>
            </form>

            {/* Quick Branch Linker (Nối nhánh & Tự động cập nhật đời con cháu) */}
            <form
              onSubmit={handleLinkBranch}
              className="space-y-3 rounded-xl border border-amber-300/70 bg-amber-50/50 p-4"
            >
              <h3 className="flex items-center gap-1.5 font-serif-vn text-sm font-extrabold text-[#7A1116]">
                <GitBranch className="h-4 w-4 text-amber-700" />
                <span>Công cụ Nối nhánh nhanh (Tự động tính lại đời của cả nhánh con)</span>
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Nhánh / Thành viên cần nối</label>
                  <select
                    value={linkMemberId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setLinkMemberId(id);
                      const m = byId.get(id);
                      setLinkFatherId(m?.father_id ?? '');
                      setLinkMotherId(m?.mother_id ?? '');
                      setLinkSpouseId(m?.spouse_id ?? '');
                    }}
                    className="gp-input text-xs"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} (Đ{m.generation})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Nối vào Bố mới</label>
                  <select
                    value={linkFatherId}
                    onChange={(e) => setLinkFatherId(e.target.value)}
                    className="gp-input text-xs"
                  >
                    <option value="">-- Không --</option>
                    {members
                      .filter((m) => m.gender === 'male' && m.id !== linkMemberId)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} (Đ{m.generation})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Nối vào Mẹ mới</label>
                  <select
                    value={linkMotherId}
                    onChange={(e) => setLinkMotherId(e.target.value)}
                    className="gp-input text-xs"
                  >
                    <option value="">-- Không --</option>
                    {members
                      .filter((m) => m.gender === 'female' && m.id !== linkMemberId)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} (Đ{m.generation})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">Hoặc ghép Vợ/Chồng</label>
                  <select
                    value={linkSpouseId}
                    onChange={(e) => setLinkSpouseId(e.target.value)}
                    className="gp-input text-xs"
                  >
                    <option value="">-- Không --</option>
                    {members
                      .filter((m) => m.id !== linkMemberId)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} (Đ{m.generation})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                >
                  <GitBranch className="h-3.5 w-3.5" /> Áp dụng Nối nhánh
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: EXPORT / IMPORT CSV & JSON */}
        {tab === 'import_export' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-[#DFCEB2] bg-white p-4">
              <h3 className="flex items-center gap-1.5 font-serif-vn text-sm font-extrabold text-[#7A1116]">
                <Download className="h-4 w-4 text-emerald-700" />
                Xuất dữ liệu sao lưu (Export)
              </h3>
              <p className="text-xs text-[#6B5446]">
                Tải về toàn bộ dữ liệu gia phả để sao lưu định kỳ hoặc mở chỉnh sửa hàng loạt trên Excel / Google Sheets.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    api
                      .downloadExport('json')
                      .then(() => onToast('Đã tải tệp sao lưu JSON!', 'success'))
                      .catch((err) => onToast(err.message, 'error'))
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#7A1116] px-4 py-2.5 text-xs font-bold text-[#FDE68A] hover:bg-[#93181E]"
                >
                  <Download className="h-4 w-4" /> Tải bản sao lưu đầy đủ (.JSON)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    api
                      .downloadExport('csv')
                      .then(() => onToast('Đã tải bảng danh sách CSV (hỗ trợ tiếng Việt Excel)!', 'success'))
                      .catch((err) => onToast(err.message, 'error'))
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-600 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                >
                  <FileSpreadsheet className="h-4 w-4" /> Xuất danh sách Excel (.CSV UTF-8)
                </button>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-[#DFCEB2] bg-white p-4">
              <h3 className="flex items-center gap-1.5 font-serif-vn text-sm font-extrabold text-[#7A1116]">
                <Upload className="h-4 w-4 text-amber-700" />
                Nhập dữ liệu từ tệp (Import)
              </h3>
              <div className="flex items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="radio"
                    name="import-mode"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                  />
                  Gộp / Cập nhật thêm
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-red-800">
                  <input
                    type="radio"
                    name="import-mode"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                  />
                  Thay thế toàn bộ
                </label>
              </div>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => jsonFileRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4AF37] bg-[#FFF8EB] px-4 py-2.5 text-xs font-bold text-[#7A1116] hover:bg-[#FDECC8]"
                >
                  <Upload className="h-4 w-4" /> Chọn tệp .JSON để nhập
                </button>
                <input
                  ref={jsonFileRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    handleUploadJson(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => csvFileRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-sky-400 bg-sky-50 px-4 py-2.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
                >
                  <Upload className="h-4 w-4" /> Chọn tệp .CSV để nhập
                </button>
                <input
                  ref={csvFileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    handleUploadCsv(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CLAN SETTINGS & PASSWORDS */}
        {tab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#DFCEB2] bg-white p-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-[#7A1116]">
                  Tên Dòng Họ (hiển thị trên cuốn thư &amp; thanh tiêu đề)
                </label>
                <input
                  type="text"
                  required
                  value={clanName}
                  onChange={(e) => setClanName(e.target.value)}
                  className="gp-input font-serif-vn font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4A2511]">Phụ đề cuốn thư</label>
                <input
                  type="text"
                  value={clanSubtitle}
                  onChange={(e) => setClanSubtitle(e.target.value)}
                  className="gp-input text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4A2511]">
                  Câu đối / Khẩu hiệu dòng họ
                </label>
                <input
                  type="text"
                  value={scrollMotto}
                  onChange={(e) => setScrollMotto(e.target.value)}
                  className="gp-input text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4A2511]">Quê quán / Nguyên quán</label>
                <input
                  type="text"
                  value={hometown}
                  onChange={(e) => setHometown(e.target.value)}
                  className="gp-input text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#4A2511]">Tên Từ Đường / Nhà thờ họ</label>
                <input
                  type="text"
                  value={ancestralHall}
                  onChange={(e) => setAncestralHall(e.target.value)}
                  className="gp-input text-xs"
                />
              </div>

              <div className="border-t border-[#EFE4D2] pt-3">
                <label className="mb-1 block text-xs font-bold text-sky-900">
                  Đổi mật khẩu Thành viên (để trống nếu giữ nguyên)
                </label>
                <input
                  type="password"
                  minLength={4}
                  value={newMemberPwd}
                  onChange={(e) => setNewMemberPwd(e.target.value)}
                  placeholder="Tối thiểu 4 ký tự..."
                  className="gp-input text-xs"
                />
              </div>
              <div className="border-t border-[#EFE4D2] pt-3">
                <label className="mb-1 block text-xs font-bold text-emerald-900">
                  Đổi mật khẩu Admin (để trống nếu giữ nguyên)
                </label>
                <input
                  type="password"
                  minLength={4}
                  value={newAdminPwd}
                  onChange={(e) => setNewAdminPwd(e.target.value)}
                  placeholder="Tối thiểu 4 ký tự..."
                  className="gp-input text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-800 hover:bg-red-100"
              >
                <RefreshCcw className="h-3.5 w-3.5" /> Khôi phục dữ liệu mẫu ban đầu
              </button>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1A1F] px-5 py-2 text-xs font-bold text-[#FDE68A] hover:bg-[#A61C24]"
              >
                <Save className="h-3.5 w-3.5" /> Lưu cài đặt
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalDialog>
  );
};

const TabBtn: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}> = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
      active
        ? 'bg-[#8B1A1F] text-[#FDE68A] shadow-xs'
        : 'border border-[#DFCEB2] bg-white text-[#5C4435] hover:bg-[#FAF1E2]'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);
