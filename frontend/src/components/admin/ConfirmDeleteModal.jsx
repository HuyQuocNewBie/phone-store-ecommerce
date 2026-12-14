import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';

/**
 * ConfirmDeleteModal — Modal xác nhận xóa dùng chung cho Admin Portal.
 * Sử dụng createPortal vào document.body để luôn phủ kín viewport.
 */
const ConfirmDeleteModal = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Xác nhận xóa',
  itemLabel = '',
  itemName = '',
  description = null,
  warningText = 'Hành động này không thể hoàn tác sau khi xóa.',
  confirmText = 'Xác nhận xóa',
  cancelText = 'Hủy',
  loading = false,
}) => {
  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onClose?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      onClick={() => {
        if (!loading) onClose?.();
      }}
    >
      <div
        className="relative w-full max-w-md bg-surface-card rounded-2xl shadow-modal overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => !loading && onClose?.()}
          disabled={loading}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50"
          aria-label="Đóng"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3.5 pr-6">
            <div className="w-11 h-11 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-ink leading-snug">
                {title}
              </h3>
              <p className="text-xs text-ink-muted mt-0.5">
                {warningText}
              </p>
            </div>
          </div>

          <div className="bg-surface-subtle rounded-xl p-3.5 text-sm text-ink-secondary leading-relaxed">
            {description ? (
              description
            ) : (
              <>
                Bạn có chắc chắn muốn xóa {itemLabel ? `${itemLabel} ` : ''}
                {itemName ? (
                  <strong className="text-status-danger-text font-semibold">"{itemName}"</strong>
                ) : (
                  'mục này'
                )}{' '}
                không?
              </>
            )}
          </div>
        </div>

        <div className="px-6 py-4 bg-canvas border-t border-line-subtle flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => !loading && onClose?.()}
            disabled={loading}
            className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-status-danger hover:bg-status-danger-strong text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Đang xóa...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{confirmText}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ConfirmDeleteModal;
