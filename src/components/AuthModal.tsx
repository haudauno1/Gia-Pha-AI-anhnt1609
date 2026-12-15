import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, LogOut, Shield, ShieldCheck, UserCheck } from 'lucide-react';
import type { UserRole } from '@shared/types';
import { api } from '@/api/client';
import { ModalDialog } from './ModalDialog';

interface AuthModalProps {
  open: boolean;
  role: UserRole;
  onClose: () => void;
  onRoleChanged: (nextRole: UserRole) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  role,
  onClose,
  onRoleChanged,
  onToast,
}) => {
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const roleLabels: Record<UserRole, string> = {
    guest: 'Khách xem (Mặc định)',
    member: 'Thành viên dòng họ',
    admin: 'Quản trị viên (Admin)',
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(password);
      onRoleChanged(res.role);
      onToast(res.message, 'success');
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await api.logout();
    onRoleChanged('guest');
    onToast('Đã chuyển về chế độ Khách xem.', 'info');
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Đăng Nhập Phân Quyền Gia Phả"
      subtitle="Phân cấp quyền xem, gửi đề xuất và quản trị dữ liệu dòng tộc"
      icon={<ShieldCheck className="h-5 w-5" />}
      maxWidthClass="w-[min(94vw,520px)]"
    >
      <div className="space-y-4">
        {/* Current Role Banner */}
        <div className="flex items-center justify-between rounded-xl border border-[#DFCEB2] bg-[#FAF4E8] px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-[#7A6355] uppercase">
              Quyền hiện tại
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-[#7A1116]">
              {role === 'admin' ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ) : role === 'member' ? (
                <UserCheck className="h-4 w-4 text-sky-600" />
              ) : (
                <Shield className="h-4 w-4 text-amber-600" />
              )}
              {roleLabels[role]}
            </p>
          </div>
          {role !== 'guest' && (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Đăng xuất
            </button>
          )}
        </div>

        {/* Password Form */}
        <form id="auth-role-form" onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="role-password-input" className="mb-1 block text-xs font-bold text-[#4A2511]">
              Nhập mật khẩu Thành viên hoặc Quản trị viên (Admin)
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B6B4A]" />
              <input
                id="role-password-input"
                type={showPwd ? 'text' : 'password'}
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu phân quyền..."
                className="gp-input pr-10 pl-9"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#7A6355] hover:text-[#2C1810]"
              >
                {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {error && <p className="mt-1.5 text-xs font-semibold text-red-700">{error}</p>}
          </div>

          {/* Demo Password Quick-Fill Helper */}
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-[#D4AF37]/70 bg-[#FFFDF6] px-3 py-2 text-[11px] text-[#6B5446]">
            <span>Mật khẩu mặc định bản demo:</span>
            <button
              type="button"
              onClick={() => setPassword('thanhvien123')}
              className="rounded bg-sky-100 px-2 py-0.5 font-mono font-bold text-sky-900 hover:bg-sky-200"
            >
              thanhvien123 (Thành viên)
            </button>
            <button
              type="button"
              onClick={() => setPassword('admin123')}
              className="rounded bg-emerald-100 px-2 py-0.5 font-mono font-bold text-emerald-900 hover:bg-emerald-200"
            >
              admin123 (Admin)
            </button>
          </div>

          {/* Role Cards matching Video 1 */}
          <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-sky-900">
                <UserCheck className="h-4 w-4 text-sky-600" />
                Thành viên
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-sky-900/80">
                Đề xuất chỉnh sửa thông tin gửi vào hàng chờ duyệt, xác nhận hồ sơ đúng và bổ sung ảnh tư liệu.
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Quản trị viên (Admin)
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-emerald-900/80">
                Duyệt đề xuất FIFO, Xuất/Nhập CSV-JSON, Sửa trực tiếp &amp; Nối nhánh, đổi tên dòng họ &amp; mật khẩu.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#D4C3A8] bg-white px-4 py-2 text-xs font-bold text-[#5C4435] hover:bg-[#F5EFE4]"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-[#8B1A1F] px-5 py-2 text-xs font-bold text-[#FDE68A] shadow-xs transition hover:bg-[#A61C24] disabled:opacity-60"
            >
              {loading ? 'Đang kiểm tra...' : 'Xác nhận'}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
};
