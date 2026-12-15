import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpenCheck,
  CalendarHeart,
  ChevronDown,
  Expand,
  Filter,
  GitFork,
  Minimize2,
  Printer,
  Search,
  Send,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { normalizeVietnamese } from '@shared/taboo';
import type { ClanSettings, ClanStats, Member, UserRole } from '@shared/types';
import type { TreeFilterOptions } from '@/utils/treeLayout';

interface HeaderBarProps {
  settings: ClanSettings;
  stats: ClanStats;
  members: Member[];
  role: UserRole;
  isRealtimeConnected: boolean;
  onlineCount: number;
  pendingProposalsCount: number;
  filters: TreeFilterOptions;
  onChangeFilters: (next: TreeFilterOptions) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onJumpToMember: (memberId: string) => void;
  onOpenModal: (
    modal:
      | 'auth'
      | 'ai'
      | 'kinship'
      | 'taboo'
      | 'memorials'
      | 'stats'
      | 'print'
      | 'proposal'
      | 'admin'
  ) => void;
  isStaticDemo?: boolean;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  settings,
  stats,
  members,
  role,
  isRealtimeConnected,
  onlineCount,
  pendingProposalsCount,
  filters,
  onChangeFilters,
  onExpandAll,
  onCollapseAll,
  onJumpToMember,
  onOpenModal,
  isStaticDemo = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [advancedFilterOpen, setAdvancedFilterOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const branches = useMemo(() => {
    const set = new Set<string>();
    members.forEach((m) => {
      if (m.branch_name) set.add(m.branch_name);
    });
    return Array.from(set);
  }, [members]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    const normQ = normalizeVietnamese(q);
    return members
      .filter((m) => {
        return (
          normalizeVietnamese(m.full_name).includes(normQ) ||
          normalizeVietnamese(m.taboo_name).includes(normQ) ||
          m.id.toLowerCase().includes(q.toLowerCase()) ||
          m.birth_date.includes(q)
        );
      })
      .slice(0, 12);
  }, [members, searchQuery]);

  const handleSelectSearch = (memberId: string) => {
    onJumpToMember(memberId);
    setSearchOpen(false);
  };

  // IME-safe Enter handling per Modern Web Guidance (prevents breaking Vietnamese Telex/VNI typing!)
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (searchResults.length > 0) {
        handleSelectSearch(searchResults[0].id);
      }
    } else if (e.key === 'Escape') {
      setSearchOpen(false);
      searchInputRef.current?.blur();
    }
  };

  const roleBadge =
    role === 'admin'
      ? { label: 'Quản trị (Admin)', cls: 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-300/60', icon: <ShieldCheck className="h-3.5 w-3.5" /> }
      : role === 'member'
      ? { label: 'Thành viên', cls: 'bg-sky-600 hover:bg-sky-500 text-white border-sky-300/60', icon: <UserCheck className="h-3.5 w-3.5" /> }
      : { label: 'Khách xem', cls: 'bg-[#4E0A0E] hover:bg-[#5E0E13] text-[#FDECC8] border-[#D4AF37]/50', icon: <Shield className="h-3.5 w-3.5" /> };

  return (
    <header className="no-print z-30 shrink-0 border-b-2 border-[#D4AF37]/80 bg-gradient-to-b from-[#7B1116] via-[#660D12] to-[#560A0E] text-[#FFF8E7] shadow-lg">
      {/* Row 1: Clan Title, Live Stats & Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2 sm:px-4">
        {/* Left: Title + Real-time + KPI summary */}
        <div className="min-w-[260px]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif-vn text-sm font-extrabold tracking-wide text-[#FDE68A] sm:text-base lg:text-lg">
              {settings.clan_name}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                isRealtimeConnected
                  ? 'border-emerald-400/50 bg-emerald-950/60 text-emerald-300'
                  : 'border-amber-400/50 bg-amber-950/60 text-amber-300'
              }`}
              title={`Đồng bộ thời gian thực — ${onlineCount} thiết bị đang kết nối`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isRealtimeConnected ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {isStaticDemo
                ? 'Demo Web (Local)'
                : isRealtimeConnected
                ? `Real-time (${onlineCount})`
                : 'Đang kết nối...'}
            </span>
          </div>

          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#FDECC8]/90 sm:text-xs">
            <span>
              Tổng: <strong className="text-[#FDE68A]">{stats.total}</strong> người
            </span>
            <span className="opacity-40">·</span>
            <span>
              <strong className="text-[#FDE68A]">{stats.generations}</strong> đời
            </span>
            <span className="opacity-40">·</span>
            <span>
              Còn sống: <strong className="text-emerald-300">{stats.alive}</strong>
            </span>
            <span className="opacity-40">·</span>
            <span>
              Khuất: <strong className="text-amber-200">{stats.deceased}</strong>
            </span>
            <span className="opacity-40">·</span>
            <span>
              Liệt sỹ: <strong className="text-rose-300">{stats.martyrs_count}</strong>
            </span>
          </p>
        </div>

        {/* Right: Primary Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenModal('ai')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FDE68A]/75 bg-gradient-to-r from-[#B45309] via-[#C2410C] to-[#9A1B1B] px-2.5 py-1.5 text-xs font-extrabold text-[#FFFBEB] shadow-xs transition hover:brightness-110"
            title="Trợ lý AI Gia Phả — Google AI Studio (Gemini)"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#FDE68A]" />
            <span>Trợ lý AI</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('kinship')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300/40 bg-[#9A251B] px-2.5 py-1.5 text-xs font-semibold text-[#FFF8E7] transition hover:bg-[#B43022]"
            title="Tra cứu danh xưng vai vế 2 chiều"
          >
            <GitFork className="h-3.5 w-3.5 text-[#FDE68A]" />
            <span>Xưng hô</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('taboo')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#7A181D] px-2.5 py-1.5 text-xs font-semibold text-[#FFF8E7] transition hover:bg-[#931E24]"
            title="Kiểm tra tên đặt cho con cháu tránh phạm húy các cụ"
          >
            <BookOpenCheck className="h-3.5 w-3.5 text-[#FDE68A]" />
            <span className="hidden sm:inline">Phạm húy</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('memorials')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#7A181D] px-2.5 py-1.5 text-xs font-semibold text-[#FFF8E7] transition hover:bg-[#931E24]"
            title="Lịch giỗ Âm lịch toàn dòng tộc"
          >
            <CalendarHeart className="h-3.5 w-3.5 text-[#FDE68A]" />
            <span>Lịch giỗ</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('stats')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#7A181D] px-2.5 py-1.5 text-xs font-semibold text-[#FFF8E7] transition hover:bg-[#931E24]"
            title="Thống kê dòng họ & Danh sách Liệt sỹ"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#FDE68A]" />
            <span className="hidden md:inline">Thống kê</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('print')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#7A181D] px-2.5 py-1.5 text-xs font-semibold text-[#FFF8E7] transition hover:bg-[#931E24]"
            title="Xuất ảnh phả đồ khổ lớn & In ấn"
          >
            <Printer className="h-3.5 w-3.5 text-[#FDE68A]" />
            <span className="hidden md:inline">In ấn</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal(role === 'admin' ? 'admin' : 'proposal')}
            className="relative inline-flex items-center gap-1.5 rounded-lg border border-amber-300/70 bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-[#3B1805] shadow-xs transition hover:bg-amber-400"
            title={
              role === 'admin'
                ? 'Mở Bảng Quản Trị & Hàng chờ duyệt FIFO'
                : 'Gửi đề xuất bổ sung hoặc chỉnh sửa thông tin gia phả'
            }
          >
            <Send className="h-3.5 w-3.5" />
            <span>{role === 'admin' ? 'Quản trị' : 'Đề xuất'}</span>
            {pendingProposalsCount > 0 && (
              <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#7A1116] px-1 text-[10px] font-bold text-[#FDE68A]">
                {pendingProposalsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('auth')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${roleBadge.cls}`}
            title="Đăng nhập phân quyền Thành viên / Quản trị viên"
          >
            {roleBadge.icon}
            <span>{roleBadge.label}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Filter Controls, Legend & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D4AF37]/25 bg-[#4B080C]/85 px-3 py-1.5 sm:px-4">
        {/* Left: Quick Tree Filters + Expand/Collapse */}
        <div className="flex flex-wrap items-center gap-1.5">
          <FilterTogglePill
            active={filters.showXuatDinh}
            onClick={() => onChangeFilters({ ...filters, showXuatDinh: !filters.showXuatDinh })}
            dotClass="bg-rose-500"
            label="Xuất đinh"
          />
          <FilterTogglePill
            active={filters.showSpouses}
            onClick={() => onChangeFilters({ ...filters, showSpouses: !filters.showSpouses })}
            dotClass="bg-amber-400"
            label="Vợ / Dâu"
          />
          <FilterTogglePill
            active={filters.showDaughters}
            onClick={() => onChangeFilters({ ...filters, showDaughters: !filters.showDaughters })}
            dotClass="bg-sky-400"
            label="Con gái"
          />

          {/* Generation Range Pill */}
          <button
            type="button"
            onClick={() => setAdvancedFilterOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
              advancedFilterOpen ||
              filters.branchFilter !== 'ALL' ||
              filters.statusFilter !== 'all' ||
              filters.minGen > 1 ||
              filters.maxGen < Math.max(1, stats.generations)
                ? 'border-[#F3D77F] bg-[#8B1A1F] text-[#FDE68A]'
                : 'border-[#D4AF37]/35 bg-[#5F0E13] text-[#FDECC8] hover:bg-[#73141A]'
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>
              ĐỜI {filters.minGen} - {Math.min(filters.maxGen, Math.max(1, stats.generations))}
            </span>
            <ChevronDown className="h-3 w-3" />
          </button>

          <div className="mx-0.5 hidden h-4 w-px bg-[#D4AF37]/30 sm:block" />

          <button
            type="button"
            onClick={onExpandAll}
            className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/30 bg-[#5F0E13] px-2 py-1 text-[11px] font-medium text-[#FDECC8] transition hover:bg-[#7A181D]"
            title="Mở toàn bộ các nhánh"
          >
            <Expand className="h-3 w-3" />
            <span>Mở hết</span>
          </button>

          <button
            type="button"
            onClick={onCollapseAll}
            className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/30 bg-[#5F0E13] px-2 py-1 text-[11px] font-medium text-[#FDECC8] transition hover:bg-[#7A181D]"
            title="Thu gọn cây về 3 đời đầu"
          >
            <Minimize2 className="h-3 w-3" />
            <span>Thu gọn</span>
          </button>
        </div>

        {/* Center/Right: Color Legend (desktop) + Live Member Search */}
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <div className="hidden items-center gap-2.5 text-[11px] text-[#FDECC8]/85 xl:flex">
            <span className="font-semibold text-[#FDE68A]">Ký hiệu:</span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs border-2 border-[#D4AF37] bg-[#B91C1C]" />
              Đích tôn / Con trưởng
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="text-rose-400">✿</span> Xuất đinh
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="text-sky-400">✿</span> Con gái
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> Chưa xác minh
            </span>
          </div>

          {/* Search Input with Instant Jump Dropdown */}
          <div className="relative w-full sm:w-60 md:w-64">
            <label htmlFor="member-tree-search" className="visually-hidden">
              Tìm họ tên hoặc mã thành viên
            </label>
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#FDECC8]/65" />
            <input
              ref={searchInputRef}
              id="member-tree-search"
              type="search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Tìm họ tên, tên húy, mã ID..."
              className="w-full rounded-lg border border-[#D4AF37]/40 bg-[#3B0609]/90 py-1 pr-7 pl-8 text-xs text-[#FFF8E7] placeholder:text-[#FDECC8]/55 focus:border-[#F3D77F] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-[#FDECC8]/65 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {searchOpen && searchQuery.trim().length > 0 && (
              <div className="styled-scroll absolute right-0 z-50 mt-1.5 max-h-80 w-full min-w-[280px] overflow-y-auto rounded-xl border border-[#D4AF37]/60 bg-[#FFFDF9] p-1.5 text-[#2C1810] shadow-2xl">
                {searchResults.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-[#7A6355]">
                    Không tìm thấy thành viên nào khớp “{searchQuery}”.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#EFE4D2]">
                    {searchResults.map((m) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectSearch(m.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#F8EEDB]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#7A1116]">
                              {m.full_name}
                              {m.is_eldest ? ' ★' : ''}
                            </p>
                            <p className="truncate text-[11px] text-[#6B5446]">
                              Đời {m.generation} · {m.branch_name}
                              {m.birth_date ? ` · ${m.birth_date}` : ''}
                            </p>
                          </div>
                          <span className="shrink-0 rounded bg-[#F1E6D2] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#5C4435]">
                            {m.id}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Expandable Advanced Filter Bar */}
      {advancedFilterOpen && (
        <div className="flex flex-wrap items-center gap-3 border-t border-[#D4AF37]/30 bg-[#3B0609] px-4 py-2 text-xs text-[#FDECC8]">
          <div className="flex items-center gap-1.5 font-semibold text-[#FDE68A]">
            <Filter className="h-3.5 w-3.5" />
            <span>Bộ lọc nâng cao:</span>
          </div>

          <label className="flex items-center gap-1.5">
            <span>Từ đời:</span>
            <select
              value={filters.minGen}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChangeFilters({ ...filters, minGen: v, maxGen: Math.max(v, filters.maxGen) });
              }}
              className="rounded border border-[#D4AF37]/40 bg-[#560A0E] px-2 py-0.5 text-xs text-white"
            >
              {Array.from({ length: Math.max(1, stats.generations) }, (_, i) => i + 1).map((g) => (
                <option key={g} value={g}>
                  Đời {g}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5">
            <span>Đến đời:</span>
            <select
              value={Math.min(filters.maxGen, Math.max(1, stats.generations))}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChangeFilters({ ...filters, maxGen: v, minGen: Math.min(filters.minGen, v) });
              }}
              className="rounded border border-[#D4AF37]/40 bg-[#560A0E] px-2 py-0.5 text-xs text-white"
            >
              {Array.from({ length: Math.max(1, stats.generations) }, (_, i) => i + 1).map((g) => (
                <option key={g} value={g}>
                  Đời {g}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5">
            <span>Chi nhánh:</span>
            <select
              value={filters.branchFilter}
              onChange={(e) => onChangeFilters({ ...filters, branchFilter: e.target.value })}
              className="rounded border border-[#D4AF37]/40 bg-[#560A0E] px-2 py-0.5 text-xs text-white"
            >
              <option value="ALL">Tất cả các chi</option>
              {branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5">
            <span>Trạng thái:</span>
            <select
              value={filters.statusFilter}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  statusFilter: e.target.value as TreeFilterOptions['statusFilter'],
                })
              }
              className="rounded border border-[#D4AF37]/40 bg-[#560A0E] px-2 py-0.5 text-xs text-white"
            >
              <option value="all">Tất cả</option>
              <option value="alive">Còn sống</option>
              <option value="deceased">Đã khuất</option>
              <option value="martyr">Liệt sỹ</option>
              <option value="unverified">Chưa xác minh</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                showXuatDinh: true,
                showSpouses: true,
                showDaughters: true,
                minGen: 1,
                maxGen: Math.max(10, stats.generations),
                branchFilter: 'ALL',
                statusFilter: 'all',
              })
            }
            className="ml-auto rounded border border-[#D4AF37]/45 px-2 py-0.5 text-[11px] font-semibold text-[#FDE68A] hover:bg-white/10"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      )}
    </header>
  );
};

const FilterTogglePill: React.FC<{
  active: boolean;
  onClick: () => void;
  dotClass: string;
  label: string;
}> = ({ active, onClick, dotClass, label }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
      active
        ? 'border-[#F3D77F]/75 bg-[#8B1A1F] text-[#FFF8E7] shadow-xs'
        : 'border-white/15 bg-black/20 text-[#FDECC8]/55 line-through hover:text-[#FDECC8]/80'
    }`}
  >
    <span className={`h-2 w-2 rounded-full ${active ? dotClass : 'bg-stone-500'}`} />
    <span>{label}</span>
  </button>
);
