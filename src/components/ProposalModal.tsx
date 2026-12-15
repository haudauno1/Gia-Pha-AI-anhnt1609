import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Send, Shield } from 'lucide-react';
import { generateNextMemberId } from '@shared/stats';
import type { Member, ProposalAction, UserRole } from '@shared/types';
import { api } from '@/api/client';
import { ModalDialog } from './ModalDialog';

interface ProposalModalProps {
  open: boolean;
  role: UserRole;
  members: Member[];
  initialAction: ProposalAction;
  initialTarget: Member | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onSubmitted: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ProposalModal: React.FC<ProposalModalProps> = ({
  open,
  role,
  members,
  initialAction,
  initialTarget,
  onClose,
  onOpenAuth,
  onSubmitted,
  onToast,
}) => {
  const [actionType, setActionType] = useState<ProposalAction>(initialAction);
  const [targetId, setTargetId] = useState<string>(initialTarget?.id ?? '');

  // Section 1: Proposer Info (Mandatory — matching Video 1)
  const [proposerName, setProposerName] = useState('');
  const [proposerContact, setProposerContact] = useState('');
  const [proposerRelation, setProposerRelation] = useState('');
  const [reason, setReason] = useState('');

  // Section 2: Member Data Payload
  const [fullName, setFullName] = useState('');
  const [tabooName, setTabooName] = useState('');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [memberType, setMemberType] = useState<Member['member_type']>('xuat_dinh');
  const [childOrder, setChildOrder] = useState(1);
  const [status, setStatus] = useState<'alive' | 'deceased'>('alive');
  const [birthDate, setBirthDate] = useState('');
  const [deathDate, setDeathDate] = useState('');
  const [lunarDeathDate, setLunarDeathDate] = useState('');
  const [occupation, setOccupation] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [biography, setBiography] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const targetMember = useMemo(
    () => members.find((m) => m.id === targetId) ?? null,
    [members, targetId]
  );

  const autoNextId = useMemo(() => {
    const gen =
      actionType === 'add_child'
        ? (targetMember?.generation ?? 1) + 1
        : targetMember?.generation ?? 1;
    return generateNextMemberId(members, gen);
  }, [members, actionType, targetMember]);

  useEffect(() => {
    if (!open) return;
    setActionType(initialAction);
    const defaultTarget = initialTarget ?? members[0] ?? null;
    setTargetId(defaultTarget?.id ?? '');
  }, [open, initialAction, initialTarget, members]);

  // Populate fields when switching target or action
  useEffect(() => {
    if (!open) return;
    if (actionType === 'update_member' && targetMember) {
      setFullName(targetMember.full_name);
      setTabooName(targetMember.taboo_name);
      setGender(targetMember.gender);
      setMemberType(targetMember.member_type);
      setChildOrder(targetMember.child_order);
      setStatus(targetMember.status);
      setBirthDate(targetMember.birth_date);
      setDeathDate(targetMember.death_date);
      setLunarDeathDate(targetMember.lunar_death_date);
      setOccupation(targetMember.occupation);
      setAddress(targetMember.address);
      setPhone(targetMember.phone);
      setBiography(targetMember.biography);
    } else if (actionType === 'add_child') {
      setFullName('');
      setTabooName('');
      setGender('male');
      setMemberType('xuat_dinh');
      const existingKids = members.filter(
        (m) => m.father_id === targetMember?.id || m.mother_id === targetMember?.id
      ).length;
      setChildOrder(existingKids + 1);
      setStatus('alive');
      setBirthDate('');
      setDeathDate('');
      setLunarDeathDate('');
      setOccupation('');
      setAddress(targetMember?.address ?? '');
      setPhone('');
      setBiography('');
    } else if (actionType === 'add_spouse') {
      const spGender = targetMember?.gender === 'male' ? 'female' : 'male';
      setFullName('');
      setTabooName('');
      setGender(spGender);
      setMemberType(spGender === 'female' ? 'vo_dau' : 'chong_re');
      setChildOrder(1);
      setStatus('alive');
      setBirthDate('');
      setDeathDate('');
      setLunarDeathDate('');
      setOccupation('');
      setAddress(targetMember?.address ?? '');
      setPhone('');
      setBiography('');
    }
  }, [open, actionType, targetMember, members]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (role === 'guest') {
      onToast('Vui lòng đăng nhập quyền Thành viên hoặc Admin trước khi gửi đề xuất.', 'info');
      onOpenAuth();
      return;
    }

    setSubmitting(true);
    try {
      const payload: Partial<Member> = {
        full_name: fullName.trim().toUpperCase(),
        taboo_name: tabooName.trim(),
        gender,
        member_type: memberType,
        child_order: Number(childOrder) || 1,
        status,
        birth_date: birthDate.trim(),
        death_date: status === 'deceased' ? deathDate.trim() : '',
        lunar_death_date: status === 'deceased' ? lunarDeathDate.trim() : '',
        occupation: occupation.trim(),
        address: address.trim(),
        phone: phone.trim(),
        biography: biography.trim(),
      };
      if (actionType !== 'update_member') {
        payload.id = autoNextId;
      }

      await api.submitProposal({
        action_type: actionType,
        target_member_id: targetId || null,
        proposer_name: proposerName.trim(),
        proposer_contact: proposerContact.trim(),
        proposer_relation: proposerRelation.trim(),
        reason: reason.trim(),
        payload,
      });

      await onSubmitted();
      onToast('Đã gửi đề xuất thành công vào hàng chờ duyệt FIFO của Ban Quản Trị!', 'success');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể gửi đề xuất.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      variant="amber"
      title="Gửi Đề Xuất Cập Nhật Thông Tin Gia Phả"
      subtitle="Mọi đề xuất từ con cháu sẽ vào hàng chờ FIFO để Ban Quản Trị đối chiếu và phê duyệt"
      icon={<Send className="h-5 w-5" />}
      maxWidthClass="w-[min(96vw,740px)]"
    >
      {role === 'guest' ? (
        <div className="space-y-4 rounded-xl border border-amber-300 bg-amber-50 p-5 text-center">
          <Shield className="mx-auto h-10 w-10 text-amber-700" />
          <div>
            <h2 className="font-serif-vn text-base font-extrabold text-[#7A1116]">
              Cần đăng nhập quyền Thành viên dòng họ
            </h2>
            <p className="mt-1 text-xs text-[#5C4435]">
              Để đảm bảo tính chính xác và tránh dữ liệu rác, vui lòng nhập mật khẩu{' '}
              <strong>Thành viên</strong> (mặc định demo: <code className="font-mono font-bold">thanhvien123</code>) trước khi gửi đề xuất.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAuth();
            }}
            className="rounded-lg bg-[#8B1A1F] px-5 py-2 text-xs font-bold text-[#FDE68A] hover:bg-[#A61C24]"
          >
            Mở hộp thoại Đăng nhập phân quyền
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Action Type & Target Selector */}
          <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF4E8] p-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#7A1116]">Loại đề xuất</label>
                <select
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value as ProposalAction)}
                  className="gp-input text-xs font-semibold"
                >
                  <option value="update_member">Sửa / Bổ sung thông tin thành viên</option>
                  <option value="add_child">Thêm con mới cho thành viên</option>
                  <option value="add_spouse">Thêm vợ / chồng cho thành viên</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#7A1116]">
                  {actionType === 'update_member'
                    ? 'Đối tượng cần sửa'
                    : actionType === 'add_child'
                    ? 'Bố hoặc Mẹ của cháu'
                    : 'Phối ngẫu của'}
                </label>
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="gp-input text-xs font-semibold"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} (Đời {m.generation} • {m.id})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {targetMember && (
              <p className="mt-2 text-[11px] font-semibold text-[#7A1116]">
                ĐỐI TƯỢNG: {targetMember.full_name} (Mã: {targetMember.id} • Đời {targetMember.generation})
              </p>
            )}
          </div>

          {/* Section 1: Proposer Info (Mandatory — matching Video 1) */}
          <fieldset className="space-y-3 rounded-xl border border-[#DFCEB2] bg-white p-3.5">
            <legend className="px-1.5 text-xs font-extrabold tracking-wide text-[#9A1B1B] uppercase">
              1. Thông tin người đề xuất (Bắt buộc)
            </legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">
                  Họ tên người gửi *
                </label>
                <input
                  type="text"
                  required
                  value={proposerName}
                  onChange={(e) => setProposerName(e.target.value)}
                  placeholder="VD: Nguyễn Văn Hán"
                  className="gp-input text-xs"
                />
                <span className="gp-field-error">Vui lòng nhập họ tên người gửi.</span>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">
                  Liên hệ / SĐT *
                </label>
                <input
                  type="tel"
                  required
                  value={proposerContact}
                  onChange={(e) => setProposerContact(e.target.value)}
                  placeholder="VD: 0968 886 990"
                  className="gp-input text-xs"
                />
                <span className="gp-field-error">Vui lòng nhập số điện thoại liên hệ.</span>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">
                  Vai trò / Mối quan hệ *
                </label>
                <input
                  type="text"
                  required
                  value={proposerRelation}
                  onChange={(e) => setProposerRelation(e.target.value)}
                  placeholder="VD: Con thứ 2 / Cháu Chi 1"
                  className="gp-input text-xs"
                />
                <span className="gp-field-error">Vui lòng ghi rõ mối quan hệ với dòng họ.</span>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">
                Ghi chú / Lý do đề xuất
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="VD: Đính chính lại năm sinh theo sổ hộ khẩu / bổ sung ngày giỗ âm lịch..."
                className="gp-input text-xs"
              />
            </div>
            <p className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              Ban Quản Trị có thể liên hệ lại qua SĐT để xác nhận trước khi công bố chính thức.
            </p>
          </fieldset>

          {/* Section 2: Member Details (matching Video 1) */}
          <fieldset className="space-y-3 rounded-xl border border-[#DFCEB2] bg-white p-3.5">
            <legend className="px-1.5 text-xs font-extrabold tracking-wide text-[#9A1B1B] uppercase">
              2. Nội dung thông tin thành viên {actionType === 'update_member' ? 'cần cập nhật' : 'mới'}
            </legend>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="VD: NGUYỄN MINH AN"
                  className="gp-input text-xs font-semibold uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">
                  Mã ID (tự động)
                </label>
                <input
                  type="text"
                  readOnly
                  value={actionType === 'update_member' ? targetId : autoNextId}
                  className="gp-input bg-[#F5EFE4] font-mono text-xs font-bold text-[#6B5446]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">
                  Tên húy / Hiệu
                </label>
                <input
                  type="text"
                  value={tabooName}
                  onChange={(e) => setTabooName(e.target.value)}
                  placeholder="Nếu có"
                  className="gp-input text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">Giới tính</label>
                <select
                  value={gender}
                  onChange={(e) => {
                    const g = e.target.value as 'male' | 'female';
                    setGender(g);
                    if (actionType === 'add_child') {
                      setMemberType(g === 'male' ? 'xuat_dinh' : 'con_gai');
                    }
                  }}
                  className="gp-input text-xs"
                >
                  <option value="male">Nam</option>
                  <option value="female">Nữ</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">Thứ tự con</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={childOrder}
                  onChange={(e) => setChildOrder(Number(e.target.value))}
                  className="gp-input text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">Trạng thái</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'alive' | 'deceased')}
                  className="gp-input text-xs"
                >
                  <option value="alive">Còn sống</option>
                  <option value="deceased">Đã khuất</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">
                  Năm / Ngày sinh
                </label>
                <input
                  type="text"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  placeholder="VD: 1990 hoặc 15/03/1990"
                  className="gp-input text-xs"
                />
              </div>
              {status === 'deceased' ? (
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">
                    Ngày giỗ Âm lịch (VD: 15/08)
                  </label>
                  <input
                    type="text"
                    value={lunarDeathDate}
                    onChange={(e) => setLunarDeathDate(e.target.value)}
                    placeholder="DD/MM (VD: 15/08)"
                    className="gp-input text-xs"
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Nếu có"
                    className="gp-input text-xs"
                  />
                </div>
              )}

              {status === 'deceased' && (
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">
                    Ngày / Năm mất
                  </label>
                  <input
                    type="text"
                    value={deathDate}
                    onChange={(e) => setDeathDate(e.target.value)}
                    placeholder="VD: 2018"
                    className="gp-input text-xs"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">Nghề nghiệp</label>
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  className="gp-input text-xs"
                />
              </div>
              <div className={status === 'deceased' ? '' : 'sm:col-span-2'}>
                <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">Địa chỉ</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="gp-input text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#4A2511]">
                Ký ức &amp; Tiểu sử
              </label>
              <textarea
                rows={2}
                value={biography}
                onChange={(e) => setBiography(e.target.value)}
                placeholder="Ghi chép ngắn về cuộc đời, công việc, kỷ niệm đáng nhớ..."
                className="gp-input text-xs"
              />
            </div>
          </fieldset>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#D4C3A8] bg-white px-4 py-2 text-xs font-bold text-[#5C4435] hover:bg-[#F5EFE4]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1A1F] px-5 py-2 text-xs font-bold text-[#FDE68A] shadow-xs hover:bg-[#A61C24] disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{submitting ? 'Đang gửi...' : 'Gửi vào hàng chờ duyệt'}</span>
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
};
