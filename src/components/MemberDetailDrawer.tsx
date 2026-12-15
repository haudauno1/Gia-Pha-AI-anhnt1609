import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  CalendarHeart,
  Camera,
  CheckCircle2,
  Edit3,
  GitFork,
  GraduationCap,
  Heart,
  Home,
  Image as ImageIcon,
  Phone,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getNextSolarForLunar, parseLunarDayMonth, pad2 } from '@shared/lunar';
import type { Member, MemberPhoto, ProposalAction, UserRole } from '@shared/types';
import { api } from '@/api/client';

interface MemberDetailDrawerProps {
  member: Member | null;
  members: Member[];
  photos: MemberPhoto[];
  role: UserRole;
  onClose: () => void;
  onSelectMember: (id: string) => void;
  onOpenKinshipWith: (memberId: string) => void;
  onOpenAiComposeFor: (memberId: string) => void;
  onOpenProposal: (action: ProposalAction, target: Member) => void;
  onAdminEdit: (member: Member) => void;
  onAdminAddChild: (parent: Member) => void;
  onAdminAddSpouse: (partner: Member) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onRequireLogin: () => void;
}

export const MemberDetailDrawer: React.FC<MemberDetailDrawerProps> = ({
  member,
  members,
  photos,
  role,
  onClose,
  onSelectMember,
  onOpenKinshipWith,
  onOpenAiComposeFor,
  onOpenProposal,
  onAdminEdit,
  onAdminAddChild,
  onAdminAddSpouse,
  onRefresh,
  onToast,
  onRequireLogin,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [verifying, setVerifying] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (member && !dialog.open) {
      dialog.showModal();
    } else if (!member && dialog.open) {
      dialog.close();
    }
    setConfirmDelete(false);
    setLightboxUrl(null);
  }, [member]);

  // Light-dismiss fallback for browsers without closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
    const onClick = (e: MouseEvent) => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        dialog.close();
      }
    };
    dialog.addEventListener('click', onClick);
    return () => dialog.removeEventListener('click', onClick);
  }, []);

  const family = useMemo(() => {
    if (!member) return null;
    const byId = new Map(members.map((m) => [m.id, m]));
    const father = member.father_id ? byId.get(member.father_id) ?? null : null;
    const mother = member.mother_id ? byId.get(member.mother_id) ?? null : null;
    const spouses = members.filter(
      (m) => m.id !== member.id && (m.id === member.spouse_id || m.spouse_id === member.id)
    );
    const children = members
      .filter((m) => m.father_id === member.id || m.mother_id === member.id)
      .sort((a, b) => a.child_order - b.child_order || (a.birth_date || '').localeCompare(b.birth_date || ''));
    const siblings = member.father_id
      ? members
          .filter((m) => m.id !== member.id && m.father_id === member.father_id)
          .sort((a, b) => a.child_order - b.child_order)
      : [];
    return { father, mother, spouses, children, siblings };
  }, [member, members]);

  const nextMemorial = useMemo(() => {
    if (!member?.lunar_death_date) return null;
    const parsed = parseLunarDayMonth(member.lunar_death_date);
    if (!parsed) return null;
    const { solarDate, daysUntil } = getNextSolarForLunar(parsed.day, parsed.month);
    return {
      lunar: `${pad2(parsed.day)}/${pad2(parsed.month)} ÂL`,
      solar: `${pad2(solarDate.day)}/${pad2(solarDate.month)}/${solarDate.year}`,
      daysUntil,
    };
  }, [member?.lunar_death_date]);

  if (!member || !family) return null;

  const memberTypeLabel: Record<Member['member_type'], string> = {
    xuat_dinh: 'Xuất đinh',
    con_gai: 'Con gái',
    vo_dau: 'Vợ / Dâu',
    chong_re: 'Chồng / Rể',
  };

  const handleVerify = async () => {
    if (role === 'guest') {
      onToast('Vui lòng đăng nhập quyền Thành viên hoặc Admin để xác nhận thông tin.', 'info');
      onRequireLogin();
      return;
    }
    setVerifying(true);
    try {
      await api.verifyMember(member.id);
      await onRefresh();
      onToast(`Đã xác nhận thông tin chính xác cho ${member.full_name}`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lỗi khi xác nhận', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleUploadFile = async (file: File | undefined, isAvatar: boolean) => {
    if (!file) return;
    if (role === 'guest') {
      onToast('Vui lòng đăng nhập quyền Thành viên hoặc Admin để tải ảnh.', 'info');
      onRequireLogin();
      return;
    }
    setUploading(true);
    try {
      await api.uploadPhoto(member.id, file, {
        is_avatar: isAvatar,
        caption: isAvatar ? `Ảnh đại diện ${member.full_name}` : `Ảnh tư liệu ${member.full_name}`,
      });
      await onRefresh();
      onToast(isAvatar ? 'Đã cập nhật ảnh đại diện!' : 'Đã thêm ảnh vào kho tư liệu!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể tải ảnh lên', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePhoto = async (photoId: number) => {
    try {
      await api.deletePhoto(photoId);
      await onRefresh();
      onToast('Đã xóa ảnh tư liệu.', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể xóa ảnh', 'error');
    }
  };

  const handleDeleteMember = async () => {
    try {
      await api.deleteMember(member.id);
      await onRefresh();
      onToast(`Đã xóa hồ sơ ${member.full_name}`, 'info');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể xóa thành viên', 'error');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="gp-drawer"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
    >
      {/* Top Crimson Profile Header (Video 2 Style) */}
      <div className="relative shrink-0 border-b-2 border-[#D4AF37] bg-gradient-to-br from-[#7B1116] via-[#660D12] to-[#4A080C] p-4 text-[#FFF8E7]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng bảng hồ sơ"
          className="absolute top-3 right-3 rounded-lg p-1.5 text-[#FDECC8] transition hover:bg-white/15"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3.5 pr-8">
          {/* Circular Portrait Avatar */}
          <div className="relative shrink-0">
            {member.avatar_url ? (
              <img
                src={member.avatar_url}
                alt={member.full_name}
                className="h-16 w-16 rounded-full border-2 border-[#D4AF37] object-cover shadow-md"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#D4AF37] bg-[#46070B] font-serif-vn text-2xl font-bold text-[#FDE68A] shadow-md">
                {member.full_name.trim().split(/\s+/).at(-1)?.charAt(0) || 'N'}
              </div>
            )}
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={uploading}
              title="Cập nhật ảnh đại diện"
              className="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full border border-[#FDE68A] bg-[#8B1A1F] text-[#FDE68A] shadow hover:bg-[#A61C24]"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleUploadFile(e.target.files?.[0], true);
                e.target.value = '';
              }}
            />
          </div>

          <div className="min-w-0 flex-1">
            <h1 id={titleId} className="font-serif-vn text-lg font-extrabold tracking-wide text-[#FDE68A]">
              {member.full_name}
            </h1>
            {member.taboo_name && (
              <p className="text-xs italic text-[#FDECC8]/90">Tên húy / Hiệu: {member.taboo_name}</p>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="rounded-full bg-white/15 px-2 py-0.5 font-semibold text-[#FDE68A]">
                {memberTypeLabel[member.member_type]} • Đời {member.generation}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-semibold ${
                  member.status === 'alive'
                    ? 'bg-emerald-500/25 text-emerald-200'
                    : 'bg-amber-200/20 text-amber-200'
                }`}
              >
                {member.status === 'alive' ? 'Còn sống' : 'Đã khuất'}
              </span>
              {Boolean(member.is_eldest) && (
                <span className="rounded-full bg-[#D4AF37] px-2 py-0.5 font-bold text-[#4A080C]">
                  Con trưởng / Đích tôn
                </span>
              )}
              {Boolean(member.is_martyr) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 font-bold text-white">
                  <Award className="h-3 w-3" /> Liệt sỹ
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-[#FDECC8]/75">
              {member.gender === 'male' ? 'Nam' : 'Nữ'} •{' '}
              {member.member_type === 'vo_dau' || member.member_type === 'chong_re'
                ? member.branch_name
                : `Thứ tự: ${member.is_eldest ? 'Con trưởng' : `Con thứ ${member.child_order}`}`}{' '}
              • Mã: <span className="font-mono font-semibold text-[#FDE68A]">{member.id}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="styled-scroll flex-1 space-y-4 overflow-y-auto p-4">
        {/* 1. Verification Block (Xác nhận cập nhật — Video 2) */}
        {!member.verified ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 shadow-xs">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="flex-1">
                <p className="text-xs font-bold text-amber-900">Xác nhận cập nhật thông tin</p>
                <p className="mt-0.5 text-xs text-amber-800/90">
                  Hồ sơ này đang ở trạng thái <strong>Chưa xác minh</strong>. Nếu bạn là người trong chi hoặc đã đối chiếu chính xác thông tin, hãy xác nhận bên dưới:
                </p>
                <button
                  type="button"
                  disabled={verifying}
                  onClick={handleVerify}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{verifying ? 'Đang xác nhận...' : 'Đồng ý & xác nhận là đúng'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs text-emerald-900">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Thông tin đã được xác minh
            </span>
            <span className="text-[11px] text-emerald-700">
              {member.verified_by || 'Ban Quản Trị'}
            </span>
          </div>
        )}

        {/* Quick Action Strip */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onOpenKinshipWith(member.id)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#FFF7E6] px-3 py-2 text-xs font-bold text-[#8B1A1F] transition hover:bg-[#FDECC8]"
          >
            <GitFork className="h-3.5 w-3.5" />
            <span>Tra xưng hô</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAiComposeFor(member.id)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-bold text-[#9A3412] transition hover:bg-orange-100"
            title="Dùng Gemini AI soạn bài Văn khấn ngày giỗ hoặc Ký ức tiểu sử"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-600" />
            <span>AI Văn khấn / Tiểu sử</span>
          </button>

          {role === 'admin' ? (
            <>
              <button
                type="button"
                onClick={() => onAdminEdit(member)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#8B1A1F] px-3 py-2 text-xs font-bold text-[#FDE68A] transition hover:bg-[#A61C24]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Sửa trực tiếp</span>
              </button>
              <button
                type="button"
                onClick={() => onAdminAddChild(member)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/30 bg-emerald-50 px-2.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <Plus className="h-3.5 w-3.5" /> Con
              </button>
              <button
                type="button"
                onClick={() => onAdminAddSpouse(member)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-600/30 bg-rose-50 px-2.5 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100"
              >
                <UserPlus className="h-3.5 w-3.5" /> Vợ/Ck
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onOpenProposal('update_member', member)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-[#3B1805] transition hover:bg-amber-400"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Đề xuất chỉnh sửa</span>
            </button>
          )}
        </div>

        {/* 2. Avatar & Document Photo Gallery (Ảnh đại diện & kho ảnh tư liệu — Video 2) */}
        <section className="rounded-xl border border-[#E5D8C2] bg-white p-3.5 shadow-xs">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 font-serif-vn text-sm font-bold text-[#7A1116]">
              <ImageIcon className="h-4 w-4 text-[#B8860B]" />
              <span>Ảnh đại diện & Kho ảnh tư liệu ({photos.length})</span>
            </h2>
            <button
              type="button"
              disabled={uploading}
              onClick={() => galleryInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/60 bg-[#FFF8E7] px-2.5 py-1 text-[11px] font-bold text-[#7A1116] hover:bg-[#FDECC8]"
            >
              <Camera className="h-3 w-3" />
              <span>{uploading ? 'Đang tải...' : 'Thêm ảnh'}</span>
            </button>
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleUploadFile(e.target.files?.[0], false);
                e.target.value = '';
              }}
            />
          </div>

          {photos.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#DFCEB2] bg-[#FAF6EE] px-3 py-3 text-center text-xs text-[#7A6355]">
              Chưa có ảnh tư liệu nào. {role === 'guest' ? 'Đăng nhập Thành viên/Admin để bổ sung ảnh kỷ niệm.' : 'Nhấn "Thêm ảnh" để lưu giữ hình ảnh tư liệu.'}
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p) => (
                <div key={p.id} className="group relative aspect-square overflow-hidden rounded-lg border border-[#DFCEB2]">
                  <button
                    type="button"
                    onClick={() => setLightboxUrl(p.url)}
                    className="h-full w-full"
                  >
                    <img
                      src={p.url}
                      alt={p.caption || member.full_name}
                      className="h-full w-full object-cover transition group-hover:scale-105"
                    />
                  </button>
                  {Boolean(p.is_avatar) && (
                    <span className="absolute bottom-1 left-1 rounded bg-[#7A1116]/90 px-1.5 py-0.5 text-[9px] font-bold text-[#FDE68A]">
                      Đại diện
                    </span>
                  )}
                  {role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => handleDeletePhoto(p.id)}
                      aria-label="Xóa ảnh"
                      className="absolute top-1 right-1 rounded-full bg-black/65 p-1 text-white opacity-0 transition group-hover:opacity-100 hover:bg-red-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {lightboxUrl && (
            <div className="mt-2.5 overflow-hidden rounded-lg border border-[#D4AF37] bg-[#1E100A] p-2">
              <div className="mb-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setLightboxUrl(null)}
                  className="text-xs font-semibold text-[#FDE68A] hover:underline"
                >
                  Đóng xem lớn ✕
                </button>
              </div>
              <img src={lightboxUrl} alt="Xem ảnh lớn" className="max-h-72 w-full rounded object-contain" />
            </div>
          )}
        </section>

        {/* 3. Memories & Biography (Ký ức & tiểu sử — Video 2) */}
        <section className="rounded-xl border border-[#E5D8C2] bg-[#FFFBF2] p-3.5 shadow-xs">
          <h2 className="mb-1.5 flex items-center gap-1.5 font-serif-vn text-sm font-bold text-[#7A1116]">
            <BookOpen className="h-4 w-4 text-[#B8860B]" />
            <span>Ký ức & Tiểu sử</span>
          </h2>
          <p className="whitespace-pre-line text-xs leading-relaxed text-[#3D2418]">
            {member.biography || 'Chưa có ghi chép tiểu sử. Con cháu có thể đề xuất bổ sung ký ức về thành viên này để lưu truyền cho thế hệ sau.'}
          </p>
        </section>

        {/* 4. Detailed Information (Thông tin chi tiết — Video 1) */}
        <section className="rounded-xl border border-[#E5D8C2] bg-white p-3.5 shadow-xs">
          <h2 className="mb-2.5 flex items-center gap-1.5 font-serif-vn text-sm font-bold text-[#7A1116]">
            <Briefcase className="h-4 w-4 text-[#B8860B]" />
            <span>Thông tin chi tiết</span>
          </h2>
          <dl className="grid grid-cols-1 gap-y-2 text-xs sm:grid-cols-2 sm:gap-x-3">
            <DetailRow label="Năm / Ngày sinh" value={member.birth_date} />
            <DetailRow
              label="Năm / Ngày mất"
              value={member.status === 'deceased' ? member.death_date || 'Đã khuất' : '—'}
            />
            {nextMemorial && (
              <div className="col-span-full rounded-lg border border-rose-200 bg-rose-50/75 px-3 py-2">
                <dt className="flex items-center gap-1 text-[11px] font-bold text-[#9A1B1B]">
                  <CalendarHeart className="h-3.5 w-3.5" />
                  Ngày giỗ Âm lịch
                </dt>
                <dd className="mt-0.5 text-xs font-semibold text-[#4A1215]">
                  {nextMemorial.lunar} · Dương lịch sắp tới: {nextMemorial.solar} (
                  {nextMemorial.daysUntil === 0 ? 'Hôm nay!' : `Còn ${nextMemorial.daysUntil} ngày`})
                </dd>
              </div>
            )}
            <DetailRow label="Nghề nghiệp" value={member.occupation} />
            <DetailRow label="Nơi công tác" value={member.workplace} />
            <DetailRow
              label="Học vị"
              value={member.academic_degree}
              icon={<GraduationCap className="h-3 w-3 text-[#8B6B4A]" />}
            />
            <DetailRow label="Học hàm" value={member.academic_title} />
            <DetailRow label="Giải thưởng / Huân chương" value={member.awards} fullWidth />
            <DetailRow
              label="Địa chỉ / Nguyên quán"
              value={member.address}
              icon={<Home className="h-3 w-3 text-[#8B6B4A]" />}
              fullWidth
            />
            <DetailRow
              label="Số điện thoại"
              value={member.phone}
              icon={<Phone className="h-3 w-3 text-[#8B6B4A]" />}
            />
            {member.husband_family_info && (
              <DetailRow label="Thông tin nhà chồng" value={member.husband_family_info} fullWidth />
            )}
            {member.notes && <DetailRow label="Ghi chú" value={member.notes} fullWidth />}
          </dl>
        </section>

        {/* 5. Family Links (Gia đình — Video 1) */}
        <section className="rounded-xl border border-[#E5D8C2] bg-white p-3.5 shadow-xs">
          <h2 className="mb-2.5 flex items-center gap-1.5 font-serif-vn text-sm font-bold text-[#7A1116]">
            <Users className="h-4 w-4 text-[#B8860B]" />
            <span>Gia đình</span>
          </h2>
          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="mb-1 text-[11px] font-semibold text-[#7A6355]">Bố</p>
                {family.father ? (
                  <FamilyChip member={family.father} onClick={() => onSelectMember(family.father!.id)} />
                ) : (
                  <span className="text-[#9E8878]">—</span>
                )}
              </div>
              <div>
                <p className="mb-1 text-[11px] font-semibold text-[#7A6355]">Mẹ</p>
                {family.mother ? (
                  <FamilyChip member={family.mother} onClick={() => onSelectMember(family.mother!.id)} />
                ) : (
                  <span className="text-[#9E8878]">—</span>
                )}
              </div>
            </div>

            {family.spouses.length > 0 && (
              <div>
                <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#7A6355]">
                  <Heart className="h-3 w-3 text-rose-500" />
                  {member.gender === 'male' ? 'Vợ' : 'Chồng'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {family.spouses.map((s) => (
                    <FamilyChip key={s.id} member={s} onClick={() => onSelectMember(s.id)} />
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between">
                <p className="text-[11px] font-semibold text-[#7A6355]">
                  Các con ({family.children.length} người, xếp trái → phải theo thứ tự)
                </p>
                {role !== 'admin' && (
                  <button
                    type="button"
                    onClick={() => onOpenProposal('add_child', member)}
                    className="text-[11px] font-bold text-[#8B1A1F] hover:underline"
                  >
                    + Đề xuất thêm con
                  </button>
                )}
              </div>
              {family.children.length === 0 ? (
                <span className="text-[#9E8878]">Chưa ghi nhận con</span>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {family.children.map((c) => (
                    <FamilyChip key={c.id} member={c} onClick={() => onSelectMember(c.id)} />
                  ))}
                </div>
              )}
            </div>

            {family.siblings.length > 0 && (
              <div>
                <p className="mb-1 text-[11px] font-semibold text-[#7A6355]">
                  Anh chị em cùng bố ({family.siblings.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {family.siblings.map((sib) => (
                    <FamilyChip key={sib.id} member={sib} onClick={() => onSelectMember(sib.id)} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 6. Complete Data Fields Summary (Toàn bộ trường dữ liệu — Video 1) */}
        <section className="rounded-xl border border-[#E5D8C2] bg-[#FAF6EE] p-3.5 text-xs">
          <h2 className="mb-2 font-serif-vn text-xs font-bold tracking-wide text-[#7A1116] uppercase">
            Toàn bộ trường dữ liệu
          </h2>
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <div>
              <span className="text-[#7A6355]">Mã định danh (ID):</span>{' '}
              <strong className="font-mono">{member.id}</strong>
            </div>
            <div>
              <span className="text-[#7A6355]">Đời thứ:</span> <strong>Đời {member.generation}</strong>
            </div>
            <div>
              <span className="text-[#7A6355]">Chi nhánh:</span> <strong>{member.branch_name}</strong>
            </div>
            <div>
              <span className="text-[#7A6355]">Thứ tự con:</span> <strong>{member.child_order}</strong>
            </div>
            <div>
              <span className="text-[#7A6355]">Phân loại:</span>{' '}
              <strong>{memberTypeLabel[member.member_type]}</strong>
            </div>
            <div>
              <span className="text-[#7A6355]">Giới tính:</span>{' '}
              <strong>{member.gender === 'male' ? 'Nam' : 'Nữ'}</strong>
            </div>
          </div>

          {role === 'admin' && (
            <div className="mt-3 border-t border-[#E5D8C2] pt-2.5">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Xóa thành viên này khỏi gia phả
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-red-300 bg-red-50 px-2.5 py-2">
                  <span className="text-[11px] font-semibold text-red-800">
                    Chắc chắn xóa {member.full_name}?
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-medium"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteMember}
                      className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-red-700"
                    >
                      Xóa ngay
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </dialog>
  );
};

const DetailRow: React.FC<{
  label: string;
  value?: string;
  icon?: React.ReactNode;
  fullWidth?: boolean;
}> = ({ label, value, icon, fullWidth }) => (
  <div className={fullWidth ? 'col-span-full' : ''}>
    <dt className="flex items-center gap-1 text-[11px] font-semibold text-[#7A6355]">
      {icon}
      {label}
    </dt>
    <dd className="mt-0.5 text-xs font-medium text-[#2C1810]">{value?.trim() || '—'}</dd>
  </div>
);

const FamilyChip: React.FC<{ member: Member; onClick: () => void }> = ({ member, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
      member.member_type === 'con_gai'
        ? 'border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100'
        : member.is_eldest
        ? 'border-[#D4AF37] bg-[#FFF8E7] text-[#9A1B1B] hover:bg-[#FDECC8]'
        : 'border-[#DFCEB2] bg-[#FAF6EE] text-[#3D2418] hover:border-[#8B1A1F] hover:bg-[#F5E7CE]'
    }`}
  >
    <span>{member.full_name}</span>
    <span className="text-[10px] font-normal opacity-75">Đ{member.generation}</span>
  </button>
);
