import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X, Trash2 } from 'lucide-react';

/**
 * DeleteConfirmModal — Modal xác nhận xóa sản phẩm khỏi giỏ hàng.
 * Sử dụng createPortal ra document.body để luôn căn giữa chuẩn xác trong viewport
 * bất kể vị trí scroll hay container cha.
 */
const DeleteConfirmModal = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Xác nhận xóa',
  message,
  itemCount = 0,
}) => {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [animating, setAnimating] = useState(false);

  // Điều khiển mount/unmount và animation đóng mở mượt mà
  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      let raf1 = 0;
      let raf2 = 0;
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setAnimating(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }

    setAnimating(false);
    const timer = setTimeout(() => setShouldRender(false), 320);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // Khóa scroll nền khi modal mở
  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Đóng modal khi nhấn Escape
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!shouldRender) return null;

  const defaultMessage =
    itemCount > 1
      ? `Bạn có chắc chắn muốn xóa ${itemCount} sản phẩm đã chọn khỏi giỏ hàng không? Hành động này không thể hoàn tác.`
      : 'Bạn có chắc chắn muốn xóa sản phẩm này khỏi giỏ hàng không? Hành động này không thể hoàn tác.';

  return createPortal(
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      {/* Overlay mờ */}
      <div
        className={`fixed inset-0 bg-ink/45 backdrop-blur-xs transition-opacity duration-300 ease-smooth ${
          animating ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Card luôn căn giữa màn hình */}
      <div
        className={`relative z-10 w-full max-w-md bg-surface-card border border-line rounded-2xl shadow-modal transition-all duration-300 ease-smooth ${
          animating ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-3'
        }`}
      >
        {/* Nút đóng góc phải */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-xl text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors duration-200 flex items-center justify-center cursor-pointer"
          aria-label="Đóng modal"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Body */}
        <div className="p-6 sm:p-7 flex flex-col items-center text-center gap-4">
          {/* Icon cảnh báo */}
          <div className="w-14 h-14 rounded-2xl bg-status-danger-bg border border-status-danger-border flex items-center justify-center text-status-danger">
            <Trash2 className="w-7 h-7" aria-hidden="true" />
          </div>

          {/* Title & Badge */}
          <div className="space-y-2">
            <h2
              id="delete-modal-title"
              className="font-display text-lg font-bold text-ink tracking-tight"
            >
              {title}
            </h2>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-status-warning-bg border border-status-warning-border text-status-warning-text text-xs font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 text-status-warning shrink-0" aria-hidden="true" />
              <span>Không thể hoàn tác sau khi xóa</span>
            </div>
          </div>

          {/* Content */}
          <p className="text-sm text-ink-muted leading-relaxed max-w-sm">
            {message || defaultMessage}
          </p>

          {/* Action Buttons */}
          <div className="w-full grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              id="delete-modal-cancel-btn"
              onClick={onClose}
              className="h-11 px-4 bg-surface-subtle hover:bg-surface-hover text-ink-secondary text-sm font-semibold rounded-xl transition-colors duration-300 ease-smooth cursor-pointer"
            >
              Hủy bỏ
            </button>

            <button
              type="button"
              id="delete-modal-confirm-btn"
              onClick={() => {
                onConfirm();
                onClose();
              }}
              className="h-11 px-4 bg-status-danger hover:bg-status-danger-strong active:scale-[0.98] text-white text-sm font-bold rounded-xl transition-all duration-300 ease-smooth flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Xác nhận xóa</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default DeleteConfirmModal;
