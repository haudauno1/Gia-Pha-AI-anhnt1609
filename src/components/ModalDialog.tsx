import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  variant?: 'crimson' | 'vermilion' | 'amber' | 'slate';
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const HEADER_GRADIENTS = {
  crimson: 'bg-gradient-to-r from-[#6B0F14] via-[#8B1A1F] to-[#6B0F14] text-[#FFF8E7]',
  vermilion: 'bg-gradient-to-r from-[#9A1B1B] via-[#C2410C] to-[#9A1B1B] text-[#FFF8E7]',
  amber: 'bg-gradient-to-r from-[#854D0E] via-[#B45309] to-[#854D0E] text-[#FFFBEB]',
  slate: 'bg-gradient-to-r from-[#1E293B] via-[#334155] to-[#1E293B] text-white',
};

/**
 * Native <dialog> modal following Modern Web Guidance:
 * - Opened via showModal() for automatic top-layer, inert background, Esc & focus return
 * - Declarative closedby="any" with pointer coordinate fallback for browsers lacking closedBy
 * - No redundant role="dialog" or aria-modal
 */
export const ModalDialog: React.FC<ModalDialogProps> = ({
  open,
  onClose,
  title,
  subtitle,
  icon,
  variant = 'crimson',
  maxWidthClass = 'w-[min(95vw,760px)]',
  children,
  footer,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback when closedby="any" is unsupported (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="gp-modal"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
    >
      <div
        className={`${maxWidthClass} flex max-h-[90dvh] flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/50 bg-[#FBF8F2] shadow-2xl`}
      >
        {/* Ceremonial Header */}
        <div
          className={`flex shrink-0 items-start justify-between gap-3 border-b-2 border-[#D4AF37]/70 px-5 py-3.5 ${HEADER_GRADIENTS[variant]}`}
        >
          <div className="flex items-start gap-2.5">
            {icon && <div className="mt-0.5 shrink-0 text-[#F3D77F]">{icon}</div>}
            <div>
              <h1 id={titleId} className="font-serif-vn text-base font-bold tracking-wide sm:text-lg">
                {title}
              </h1>
              {subtitle && <p className="mt-0.5 text-xs text-[#FDECC8]/90">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1.5 text-[#FDECC8] transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#F3D77F]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="styled-scroll flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {/* Optional Sticky Footer */}
        {footer && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-[#E6DAC4] bg-[#F5EFE4] px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
};
