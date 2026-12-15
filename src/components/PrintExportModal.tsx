import React, { useState } from 'react';
import { Download, FileCode2, Image as ImageIcon, Printer } from 'lucide-react';
import { toPng, toSvg } from 'html-to-image';
import type { ClanSettings, ClanStats } from '@shared/types';
import { ModalDialog } from './ModalDialog';

interface PrintExportModalProps {
  open: boolean;
  settings: ClanSettings;
  stats: ClanStats;
  getTreeElement: () => HTMLDivElement | null;
  onExpandAllBeforeExport: () => void;
  onClose: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const PrintExportModal: React.FC<PrintExportModalProps> = ({
  open,
  settings,
  stats,
  getTreeElement,
  onExpandAllBeforeExport,
  onClose,
  onToast,
}) => {
  const [pixelRatio, setPixelRatio] = useState<number>(2);
  const [exporting, setExporting] = useState(false);

  const safeSlug = settings.clan_name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .toLowerCase()
    .replace(/^-|-$/g, '') || 'gia-pha';

  const handleExportPng = async () => {
    const el = getTreeElement();
    if (!el) {
      onToast('Không tìm thấy khung phả đồ để xuất ảnh.', 'error');
      return;
    }
    setExporting(true);
    try {
      const dataUrl = await toPng(el, {
        pixelRatio,
        backgroundColor: '#F5EFE6',
        cacheBust: true,
      });
      const link = document.createElement('a');
      link.download = `${safeSlug}-pha-do-${pixelRatio}x.png`;
      link.href = dataUrl;
      link.click();
      onToast(`Đã xuất ảnh phả đồ khổ lớn (${pixelRatio}x PNG) thành công!`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lỗi khi xuất ảnh PNG.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportSvg = async () => {
    const el = getTreeElement();
    if (!el) return;
    setExporting(true);
    try {
      const dataUrl = await toSvg(el, {
        backgroundColor: '#F5EFE6',
        cacheBust: true,
      });
      const link = document.createElement('a');
      link.download = `${safeSlug}-pha-do-vector.svg`;
      link.href = dataUrl;
      link.click();
      onToast('Đã xuất tệp Vector SVG sắc nét cho nhà in!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lỗi khi xuất SVG.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handlePrintDirectory = () => {
    onClose();
    setTimeout(() => {
      window.print();
    }, 150);
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="In Ấn & Xuất Ảnh Phả Đồ Khổ Lớn"
      subtitle="Xuất phả đồ sắc nét treo Từ đường kèm danh sách chi tiết từng thế hệ"
      icon={<Printer className="h-5 w-5" />}
      maxWidthClass="w-[min(95vw,660px)]"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-[#DFCEB2] bg-[#FAF4E8] p-3.5 text-xs text-[#4A2511]">
          <p>
            Đang sẵn sàng xuất phả đồ cho <strong>{settings.clan_name}</strong> ({stats.total} thành viên ·{' '}
            {stats.generations} đời). Nếu bạn đang thu gọn một số nhánh, hãy nhấn nút dưới để mở toàn bộ cây trước khi xuất:
          </p>
          <button
            type="button"
            onClick={() => {
              onExpandAllBeforeExport();
              onToast('Đã mở toàn bộ các nhánh trên phả đồ.', 'info');
            }}
            className="mt-2 rounded-lg border border-[#D4AF37] bg-white px-3 py-1 text-[11px] font-bold text-[#7A1116] hover:bg-[#FFF8EB]"
          >
            Mở hết tất cả các nhánh trước khi xuất
          </button>
        </div>

        {/* Option 1: High-res PNG */}
        <div className="rounded-xl border border-[#E5D8C2] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-1.5 font-serif-vn text-sm font-extrabold text-[#7A1116]">
                <ImageIcon className="h-4 w-4 text-[#B8860B]" />
                1. Xuất ảnh phả đồ khổ lớn (.PNG độ phân giải cao)
              </h2>
              <p className="mt-0.5 text-xs text-[#6B5446]">
                Bao gồm Cuốn thư Song Long, vạch phân tầng Đời và toàn bộ cây phả hệ để in bạt / đóng khung treo nhà thờ họ.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={pixelRatio}
                onChange={(e) => setPixelRatio(Number(e.target.value))}
                className="gp-input w-auto text-xs font-bold"
                aria-label="Chọn độ phân giải ảnh PNG"
              >
                <option value={2}>Chuẩn in A2 (2x)</option>
                <option value={3}>Khổ lớn A1 (3x)</option>
                <option value={4}>Siêu nét A0 (4x)</option>
              </select>
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportPng}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#8B1A1F] px-4 py-2 text-xs font-bold text-[#FDE68A] hover:bg-[#A61C24] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exporting ? 'Đang xuất...' : 'Tải ảnh PNG'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Option 2: Vector SVG */}
        <div className="rounded-xl border border-[#E5D8C2] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-1.5 font-serif-vn text-sm font-extrabold text-[#7A1116]">
                <FileCode2 className="h-4 w-4 text-sky-700" />
                2. Xuất tệp Vector vô cực (.SVG cho xưởng in)
              </h2>
              <p className="mt-0.5 text-xs text-[#6B5446]">
                Phóng to mọi kích thước không vỡ chữ — thuận tiện gửi trực tiếp cho nhà in thiết kế khổ lớn.
              </p>
            </div>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportSvg}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#FFF8EB] px-4 py-2 text-xs font-bold text-[#7A1116] hover:bg-[#FDECC8] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" /> Tải Vector SVG
            </button>
          </div>
        </div>

        {/* Option 3: Print / Save PDF Directory */}
        <div className="rounded-xl border border-[#E5D8C2] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-1.5 font-serif-vn text-sm font-extrabold text-[#7A1116]">
                <Printer className="h-4 w-4 text-emerald-700" />
                3. In / Lưu PDF Danh Sách Gia Phả &amp; Lịch Giỗ
              </h2>
              <p className="mt-0.5 text-xs text-[#6B5446]">
                Tạo bản in sạch đẹp khổ A4 gồm Thông tin Từ đường, Bảng danh sách từng đời, Liệt sỹ và Lịch giỗ Âm lịch.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePrintDirectory}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <Printer className="h-3.5 w-3.5" /> In / Xuất PDF ngay
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
};
