import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Compass,
  Crown,
  Map as MapIcon,
  Maximize2,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { ClanSettings, Member } from '@shared/types';
import {
  computeFamilyTreeLayout,
  type TreeFilterOptions,
  type TreeUnitNode,
} from '@/utils/treeLayout';
import { CeremonialBanner } from './CeremonialBanner';

export interface FamilyTreeCanvasHandle {
  focusOnMember: (memberId: string) => void;
  fitToScreen: () => void;
  centerRoot: () => void;
  getExportElement: () => HTMLDivElement | null;
}

interface FamilyTreeCanvasProps {
  settings: ClanSettings;
  members: Member[];
  filters: TreeFilterOptions;
  collapsedIds: Set<string>;
  selectedMemberId: string | null;
  highlightedMemberId: string | null;
  onToggleCollapse: (unitId: string) => void;
  onSelectMember: (memberId: string) => void;
}

const MIN_SCALE = 0.14;
const MAX_SCALE = 2.2;

export const FamilyTreeCanvas = React.forwardRef<FamilyTreeCanvasHandle, FamilyTreeCanvasProps>(
  (
    {
      settings,
      members,
      filters,
      collapsedIds,
      selectedMemberId,
      highlightedMemberId,
      onToggleCollapse,
      onSelectMember,
    },
    ref
  ) => {
    const viewportRef = useRef<HTMLDivElement>(null);
    const exportCanvasRef = useRef<HTMLDivElement>(null);

    const [transform, setTransform] = useState({ x: 0, y: 0, scale: 0.88 });
    const [isDragging, setIsDragging] = useState(false);
    const [showMinimap, setShowMinimap] = useState(true);

    const dragRef = useRef<{
      active: boolean;
      moved: boolean;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
    }>({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

    const pinchRef = useRef<{
      dist: number;
      scale: number;
      midX: number;
      midY: number;
      origX: number;
      origY: number;
    } | null>(null);

    const layout = useMemo(
      () => computeFamilyTreeLayout(members, filters, collapsedIds, selectedMemberId),
      [members, filters, collapsedIds, selectedMemberId]
    );

    const centerRoot = useCallback(() => {
      const vp = viewportRef.current;
      if (!vp) return;
      const vw = vp.clientWidth;
      const vh = vp.clientHeight;
      const scale = vw < 640 ? 0.62 : 0.88;
      const x = vw / 2 - layout.bannerCenterX * scale;
      const y = Math.min(20, vh * 0.04);
      setTransform({ x, y, scale });
    }, [layout.bannerCenterX]);

    const fitToScreen = useCallback(() => {
      const vp = viewportRef.current;
      if (!vp) return;
      const vw = vp.clientWidth;
      const vh = vp.clientHeight;
      let minX = layout.bannerCenterX - 300;
      let maxX = layout.bannerCenterX + 300;
      let minY = layout.bannerTop;
      let maxY = layout.bannerTop + 160;
      for (const u of layout.units) {
        if (u.x < minX) minX = u.x;
        if (u.x + u.width > maxX) maxX = u.x + u.width;
        if (u.y < minY) minY = u.y;
        if (u.y + u.height + 24 > maxY) maxY = u.y + u.height + 24;
      }
      const contentW = Math.max(300, maxX - minX);
      const contentH = Math.max(240, maxY - minY);
      const pad = 36;
      const scale = Math.max(
        MIN_SCALE,
        Math.min(1.05, Math.min((vw - pad * 2) / contentW, (vh - pad * 2) / contentH))
      );
      const x = (vw - contentW * scale) / 2 - minX * scale;
      const y = (vh - contentH * scale) / 2 - minY * scale;
      setTransform({ x, y, scale });
    }, [layout.bannerCenterX, layout.bannerTop, layout.units]);

    const focusOnMember = useCallback(
      (memberId: string) => {
        const vp = viewportRef.current;
        if (!vp) return;
        const unit = layout.units.find(
          (u) => u.id === memberId || u.spouses.some((s) => s.id === memberId)
        );
        if (!unit) return;
        const vw = vp.clientWidth;
        const vh = vp.clientHeight;
        const targetScale = Math.max(0.85, Math.min(1.1, transform.scale));
        const x = vw / 2 - unit.centerX * targetScale;
        const y = vh / 2 - (unit.y + unit.height / 2) * targetScale;
        setTransform({ x, y, scale: targetScale });
      },
      [layout.units, transform.scale]
    );

    useImperativeHandle(
      ref,
      () => ({
        focusOnMember,
        fitToScreen,
        centerRoot,
        getExportElement: () => exportCanvasRef.current,
      }),
      [focusOnMember, fitToScreen, centerRoot]
    );

    // Center root once on initial mount
    const initializedRef = useRef(false);
    useEffect(() => {
      if (!initializedRef.current && layout.units.length > 0) {
        initializedRef.current = true;
        centerRoot();
      }
    }, [layout.units.length, centerRoot]);

    // Smooth cursor-centered wheel zoom
    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.91;
      setTransform((prev) => {
        const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev.scale * zoomFactor));
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: mouseX - (mouseX - prev.x) * ratio,
          y: mouseY - (mouseY - prev.y) * ratio,
        };
      });
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      // Ignore drag initiation on interactive buttons
      if ((e.target as HTMLElement).closest('button')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      dragRef.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        origX: transform.x,
        origY: transform.y,
      };
      setIsDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        dragRef.current.moved = true;
      }
      setTransform((prev) => ({
        ...prev,
        x: dragRef.current.origX + dx,
        y: dragRef.current.origY + dy,
      }));
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      setIsDragging(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    };

    // 2-finger pinch zoom for phones / tablets
    const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
      if (e.touches.length === 2) {
        dragRef.current.active = false;
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const vp = viewportRef.current?.getBoundingClientRect();
        pinchRef.current = {
          dist,
          scale: transform.scale,
          midX: (t1.clientX + t2.clientX) / 2 - (vp?.left ?? 0),
          midY: (t1.clientY + t2.clientY) / 2 - (vp?.top ?? 0),
          origX: transform.x,
          origY: transform.y,
        };
      }
    };

    const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
      if (e.touches.length === 2 && pinchRef.current) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const factor = dist / Math.max(1, pinchRef.current.dist);
        const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, pinchRef.current.scale * factor));
        const ratio = nextScale / pinchRef.current.scale;
        setTransform({
          scale: nextScale,
          x: pinchRef.current.midX - (pinchRef.current.midX - pinchRef.current.origX) * ratio,
          y: pinchRef.current.midY - (pinchRef.current.midY - pinchRef.current.origY) * ratio,
        });
      }
    };

    const handleTouchEnd = () => {
      pinchRef.current = null;
    };

    const zoomBy = (factor: number) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const cx = vp.clientWidth / 2;
      const cy = vp.clientHeight / 2;
      setTransform((prev) => {
        const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        };
      });
    };

    return (
      <div
        ref={viewportRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`parchment-canvas relative flex-1 overflow-hidden touch-none select-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Transformed Pan/Zoom Tree Surface */}
        <div
          style={{
            transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`,
            transformOrigin: '0 0',
          }}
          className="absolute top-0 left-0 will-change-transform"
        >
          {/* Full Unclipped Exportable Tree Canvas */}
          <div
            ref={exportCanvasRef}
            style={{ width: layout.canvasWidth, height: layout.canvasHeight }}
            className="parchment-canvas relative"
          >
            {/* Horizontal Generation Guide Bands & Left Rail Labels */}
            {layout.bands.map((band, idx) => (
              <div
                key={band.generation}
                style={{ top: band.y - 18, height: band.height }}
                className={`pointer-events-none absolute right-0 left-0 border-t border-dashed border-[#D6C3A3]/75 ${
                  idx % 2 === 1 ? 'bg-[#EADBC3]/20' : ''
                }`}
              >
                <div className="sticky left-3 inline-flex items-center gap-1.5 rounded-r-full border border-l-0 border-[#D4AF37]/60 bg-[#7A1116]/90 px-3 py-1 text-[11px] font-bold tracking-wider text-[#FDE68A] shadow-xs">
                  <span>ĐỜI {band.generation}</span>
                  <span className="text-[10px] font-normal text-[#FDECC8]/80">({band.count})</span>
                </div>
              </div>
            ))}

            {/* Ornate Twin Dragons Ceremonial Scroll Plaque centered above Cụ Tổ */}
            <div
              style={{
                left: layout.bannerCenterX,
                top: layout.bannerTop,
                transform: 'translateX(-50%)',
              }}
              className="absolute z-10"
            >
              <CeremonialBanner
                clanName={settings.clan_name}
                subtitle={settings.clan_subtitle}
                motto={settings.scroll_motto}
              />
            </div>

            {/* Orthogonal SVG Connectors */}
            <svg
              width={layout.canvasWidth}
              height={layout.canvasHeight}
              className="pointer-events-none absolute inset-0"
              aria-hidden="true"
            >
              {layout.connectors.map((c) => (
                <path
                  key={c.id}
                  d={c.path}
                  fill="none"
                  stroke={c.isHighlighted ? '#B91C1C' : '#9B7B56'}
                  strokeWidth={c.isHighlighted ? 3 : 1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </svg>

            {/* Family Unit Cards */}
            {layout.units.map((unit) => (
              <FamilyUnitCard
                key={unit.id}
                unit={unit}
                selectedMemberId={selectedMemberId}
                highlightedMemberId={highlightedMemberId}
                onSelectMember={(id) => {
                  if (dragRef.current.moved) return;
                  onSelectMember(id);
                }}
                onToggleCollapse={() => onToggleCollapse(unit.id)}
              />
            ))}

            {/* Empty state when filters hide everything */}
            {layout.units.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center">
                <p className="font-serif-vn text-lg font-bold text-[#7A1116]">
                  Không có thành viên nào hiển thị với bộ lọc hiện tại
                </p>
                <p className="mt-1 text-sm text-[#6B5446]">
                  Hãy bật lại bộ lọc Xuất đinh / Vợ Dâu / Con gái hoặc đặt lại khoảng đời.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Floating Bottom-Left Helper Tip */}
        <div className="no-print pointer-events-none absolute bottom-3 left-3 hidden rounded-full border border-[#D4AF37]/45 bg-[#FFFDF9]/90 px-3 py-1 text-[11px] text-[#5C4435] shadow-xs backdrop-blur-xs sm:block">
          Kéo chuột để di chuyển · Cuộn để phóng to/thu nhỏ · Nhấn vào thành viên xem hồ sơ chi tiết
        </div>

        {/* Floating Bottom-Right Zoom & Navigation Controls */}
        <div className="no-print absolute right-3 bottom-3 z-20 flex flex-col items-end gap-2">
          {/* Optional Mini-Map */}
          {showMinimap && layout.units.length > 0 && (
            <div className="hidden overflow-hidden rounded-xl border border-[#D4AF37]/60 bg-[#FBF6EC]/95 p-1.5 shadow-lg backdrop-blur-xs sm:block">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-[#7A1116]">
                <span>Sơ đồ thu nhỏ</span>
                <span>{Math.round(transform.scale * 100)}%</span>
              </div>
              <svg
                viewBox={`0 0 ${layout.canvasWidth} ${layout.canvasHeight}`}
                className="h-24 w-40 rounded border border-[#E5D6BC] bg-[#F5EFE6]"
              >
                {layout.connectors.map((c) => (
                  <path
                    key={c.id}
                    d={c.path}
                    fill="none"
                    stroke="#B89B74"
                    strokeWidth={6}
                  />
                ))}
                {layout.units.map((u) => (
                  <rect
                    key={u.id}
                    x={u.x}
                    y={u.y}
                    width={u.width}
                    height={u.height}
                    rx={12}
                    fill={
                      u.id === selectedMemberId
                        ? '#D97706'
                        : u.isRoot
                        ? '#7A1116'
                        : u.primary.member_type === 'con_gai'
                        ? '#0284C7'
                        : '#9F1D22'
                    }
                  />
                ))}
              </svg>
            </div>
          )}

          {/* Control Bar */}
          <div className="flex items-center gap-1 rounded-xl border border-[#D4AF37]/60 bg-[#FFFDF9]/95 p-1 shadow-lg backdrop-blur-xs">
            <button
              type="button"
              onClick={() => zoomBy(1.18)}
              aria-label="Phóng to"
              title="Phóng to"
              className="rounded-lg p-1.5 text-[#5C2B1A] transition hover:bg-[#F3E6D0]"
            >
              <Plus className="h-4 w-4" />
            </button>
            <span className="min-w-[42px] text-center text-xs font-bold text-[#7A1116]">
              {Math.round(transform.scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => zoomBy(0.84)}
              aria-label="Thu nhỏ"
              title="Thu nhỏ"
              className="rounded-lg p-1.5 text-[#5C2B1A] transition hover:bg-[#F3E6D0]"
            >
              <Minus className="h-4 w-4" />
            </button>
            <div className="mx-0.5 h-4 w-px bg-[#DFCEB2]" />
            <button
              type="button"
              onClick={fitToScreen}
              aria-label="Vừa màn hình"
              title="Vừa màn hình"
              className="rounded-lg p-1.5 text-[#5C2B1A] transition hover:bg-[#F3E6D0]"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={centerRoot}
              aria-label="Về Cụ Tổ"
              title="Về Cụ Tổ (Đời 1)"
              className="rounded-lg p-1.5 text-[#5C2B1A] transition hover:bg-[#F3E6D0]"
            >
              <Compass className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowMinimap((v) => !v)}
              aria-label="Bật tắt sơ đồ thu nhỏ"
              title="Bật/tắt sơ đồ thu nhỏ"
              className={`hidden rounded-lg p-1.5 transition sm:inline-flex ${
                showMinimap ? 'bg-[#7A1116] text-[#FDE68A]' : 'text-[#5C2B1A] hover:bg-[#F3E6D0]'
              }`}
            >
              <MapIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }
);

FamilyTreeCanvas.displayName = 'FamilyTreeCanvas';

// ==================== INDIVIDUAL CEREMONIAL MEMBER / COUPLE CARD ====================
const FamilyUnitCard: React.FC<{
  unit: TreeUnitNode;
  selectedMemberId: string | null;
  highlightedMemberId: string | null;
  onSelectMember: (id: string) => void;
  onToggleCollapse: () => void;
}> = ({ unit, selectedMemberId, highlightedMemberId, onSelectMember, onToggleCollapse }) => {
  const { primary, spouses, isRoot } = unit;
  const isPrimarySelected = selectedMemberId === primary.id;
  const isHighlighted =
    highlightedMemberId === primary.id || spouses.some((s) => s.id === highlightedMemberId);

  const isDaughter = primary.member_type === 'con_gai';
  const isEldest = Boolean(primary.is_eldest);

  const formatLifeSpan = (m: Member) => {
    if (m.birth_date && m.death_date) return `${m.birth_date} – ${m.death_date}`;
    if (m.birth_date) return m.status === 'deceased' ? `${m.birth_date} – Khuất` : `Sinh: ${m.birth_date}`;
    return m.status === 'deceased' ? 'Đã khuất' : 'Còn sống';
  };

  return (
    <div
      style={{
        left: unit.x,
        top: unit.y,
        width: unit.width,
      }}
      className="absolute z-10 flex flex-col items-center"
    >
      {/* Root Ancestor Ceremonial Double Card (ĐỜI 1 • CỤ TỔ) */}
      {isRoot ? (
        <div
          className={`w-full overflow-hidden rounded-xl border-2 border-[#D4AF37] bg-gradient-to-b from-[#8B141A] to-[#630B10] text-[#FFF8E7] shadow-[0_8px_22px_rgba(90,12,16,0.32)] transition hover:shadow-[0_10px_28px_rgba(90,12,16,0.45)] ${
            isHighlighted ? 'member-highlight-ring' : ''
          }`}
        >
          <div className="flex items-center justify-center gap-1 border-b border-[#D4AF37]/50 bg-[#4A070B]/70 px-2 py-1 text-[10px] font-extrabold tracking-widest text-[#FDE68A] uppercase">
            <Crown className="h-3 w-3 text-[#F3D77F]" />
            <span>ĐỜI 1 • CỤ THỦY TỔ</span>
          </div>

          <button
            type="button"
            onClick={() => onSelectMember(primary.id)}
            className={`w-full px-3 py-2 text-center transition hover:bg-white/10 ${
              isPrimarySelected ? 'bg-white/15 ring-2 ring-[#FDE68A] ring-inset' : ''
            }`}
          >
            <p className="font-serif-vn text-sm font-extrabold tracking-wide text-[#FDE68A]">
              {primary.full_name}
            </p>
            {primary.taboo_name && (
              <p className="text-[10px] italic text-[#FDECC8]/85">{primary.taboo_name}</p>
            )}
            <p className="mt-0.5 text-[10px] text-[#FDECC8]/80">
              {formatLifeSpan(primary)}
              {primary.lunar_death_date ? ` · Giỗ ${primary.lunar_death_date} ÂL` : ''}
            </p>
          </button>

          {spouses.map((sp) => (
            <button
              key={sp.id}
              type="button"
              onClick={() => onSelectMember(sp.id)}
              className={`w-full border-t border-[#D4AF37]/35 bg-[#530A0E]/80 px-3 py-1.5 text-center transition hover:bg-white/10 ${
                selectedMemberId === sp.id ? 'bg-white/15 ring-2 ring-[#FDE68A] ring-inset' : ''
              }`}
            >
              <p className="font-serif-vn text-xs font-bold text-[#FDECC8]">
                <span className="mr-1 text-[10px] font-normal text-[#F3D77F]">Phu nhân:</span>
                {sp.full_name}
              </p>
              <p className="text-[10px] text-[#FDECC8]/75">
                {formatLifeSpan(sp)}
                {sp.lunar_death_date ? ` · Giỗ ${sp.lunar_death_date} ÂL` : ''}
              </p>
            </button>
          ))}
        </div>
      ) : (
        /* Standard Patrilineal / Daughter / Couple Card */
        <div
          className={`w-full overflow-hidden rounded-xl bg-[#FFFDF9] shadow-[0_3px_12px_rgba(62,32,16,0.12)] transition hover:-translate-y-0.5 hover:shadow-[0_6px_18px_rgba(62,32,16,0.2)] ${
            isEldest
              ? 'border-2 border-[#D4AF37] ring-1 ring-[#FDE68A]/70'
              : isDaughter
              ? 'border border-sky-400/80'
              : 'border border-[#C9A882]'
          } ${isHighlighted ? 'member-highlight-ring' : ''}`}
        >
          {/* Top Accent Strip */}
          <div
            className={`flex items-center justify-between px-2 py-0.5 text-[9px] font-bold tracking-wide ${
              isEldest
                ? 'bg-gradient-to-r from-[#8B1A1F] via-[#B4232A] to-[#8B1A1F] text-[#FDE68A]'
                : isDaughter
                ? 'bg-sky-700 text-sky-50'
                : 'bg-[#7A181D] text-[#FDECC8]'
            }`}
          >
            <span className="inline-flex items-center gap-1 truncate">
              <span>{isDaughter ? '✿' : '✿'}</span>
              <span>
                Đời {primary.generation}
                {isEldest ? ' • Trưởng' : primary.child_order > 1 ? ` • Con thứ ${primary.child_order}` : ''}
              </span>
            </span>

            <span className="flex shrink-0 items-center gap-1">
              {Boolean(primary.is_martyr) && (
                <span className="inline-flex items-center gap-0.5 rounded bg-amber-300 px-1 text-[8px] font-extrabold text-[#7A1116]">
                  <Award className="h-2.5 w-2.5" /> LIỆT SỸ
                </span>
              )}
              {!primary.verified && (
                <span
                  title="Thông tin chưa xác minh"
                  className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400 text-[#4A2511]"
                >
                  <AlertCircle className="h-2.5 w-2.5" />
                </span>
              )}
            </span>
          </div>

          {/* Primary Member Section */}
          <button
            type="button"
            onClick={() => onSelectMember(primary.id)}
            className={`flex w-full items-center gap-2 px-2.5 py-2 text-left transition hover:bg-[#FAF1E2] ${
              isPrimarySelected ? 'bg-[#F8E9CE] ring-2 ring-[#B91C1C] ring-inset' : ''
            }`}
          >
            {/* Avatar Initial or Uploaded Photo */}
            {primary.avatar_url ? (
              <img
                src={primary.avatar_url}
                alt={primary.full_name}
                className="h-8 w-8 shrink-0 rounded-full border border-[#D4AF37] object-cover"
              />
            ) : (
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  isDaughter
                    ? 'bg-sky-100 text-sky-800 border border-sky-300'
                    : isEldest
                    ? 'bg-amber-100 text-[#9A1B1B] border border-[#D4AF37]'
                    : 'bg-rose-50 text-[#8B1A1F] border border-rose-200'
                }`}
              >
                {primary.full_name.trim().split(/\s+/).at(-1)?.charAt(0) || 'N'}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p
                className={`truncate font-serif-vn text-xs font-extrabold leading-tight ${
                  isEldest
                    ? 'text-[#B91C1C]'
                    : isDaughter
                    ? 'text-sky-900'
                    : 'text-[#2C1810]'
                }`}
                title={primary.full_name}
              >
                {primary.full_name}
              </p>
              <p className="mt-0.5 truncate text-[10px] text-[#6B5446]">
                {formatLifeSpan(primary)}
              </p>
              {primary.lunar_death_date && (
                <p className="truncate text-[9px] font-semibold text-[#9A1B1B]">
                  Giỗ: {primary.lunar_death_date} ÂL
                </p>
              )}
            </div>
          </button>

          {/* Attached Spouse Row(s) */}
          {spouses.map((sp) => {
            const spSelected = selectedMemberId === sp.id;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => onSelectMember(sp.id)}
                className={`flex w-full items-center gap-2 border-t border-dashed border-[#DFCBB0] bg-[#FAF4EA] px-2.5 py-1.5 text-left transition hover:bg-[#F3E5CE] ${
                  spSelected ? 'bg-[#F8E9CE] ring-2 ring-[#B91C1C] ring-inset' : ''
                }`}
              >
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-rose-300/80 bg-white text-[9px] font-bold text-[#9A1B1B]">
                  {sp.gender === 'female' ? 'Vợ' : 'Ck'}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-[11px] font-bold text-[#4A2511]"
                    title={sp.full_name}
                  >
                    {sp.full_name}
                  </p>
                  <p className="truncate text-[9.5px] text-[#7A6355]">
                    {formatLifeSpan(sp)}
                    {sp.lunar_death_date ? ` · ${sp.lunar_death_date} ÂL` : ''}
                  </p>
                </div>
                {!sp.verified && (
                  <Sparkles className="h-3 w-3 shrink-0 text-amber-500" aria-label="Chưa xác minh" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Collapse / Expand Child Count Pill (-2 / +2) matching Video 1 */}
      {unit.totalDirectChildren > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse();
          }}
          title={unit.isCollapsed ? `Mở ${unit.totalDirectChildren} nhánh con` : 'Thu gọn nhánh con'}
          className={`-mt-2.5 z-20 inline-flex h-5 min-w-7 items-center justify-center rounded-full border px-1.5 text-[10px] font-extrabold shadow-xs transition ${
            unit.isCollapsed
              ? 'border-[#D4AF37] bg-[#8B1A1F] text-[#FDE68A] hover:bg-[#A61C24]'
              : 'border-[#C8B292] bg-[#FFFDF9] text-[#5C3A21] hover:border-[#8B1A1F] hover:text-[#8B1A1F]'
          }`}
        >
          {unit.isCollapsed ? `+${unit.totalDirectChildren}` : `-${unit.totalDirectChildren}`}
        </button>
      )}
    </div>
  );
};
