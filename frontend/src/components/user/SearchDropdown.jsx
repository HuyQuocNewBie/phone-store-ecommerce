import React from 'react';
import { useNavigate } from 'react-router-dom';
import { History, Search, Trash2, X, ArrowRight, Loader2, Package, Sparkles } from 'lucide-react';

/**
 * SearchDropdown Component — SmartZone Unified Design System
 *
 * Hiển thị dropdown gợi ý khi người dùng tìm kiếm:
 * - Khi chưa gõ: Hiển thị Lịch sử từ khóa tìm kiếm (localStorage).
 * - Khi gõ từ khóa: Hiển thị kết quả gợi ý API (/api/v1/search/suggest).
 */
const SearchDropdown = ({
  isOpen,
  onClose,
  searchTerm,
  history = [],
  suggestions = [],
  loading = false,
  onSelectKeyword,
  onRemoveHistoryItem,
  onClearAllHistory,
}) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  const formatVND = (price) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(price || 0);
  };

  const handleProductClick = (product) => {
    onSelectKeyword(product.TenSanPham, product.MaSanPham);
    navigate(`/products/${product.MaSanPham}`);
    onClose();
  };

  const isSearchEmpty = searchTerm.trim() === '';

  return (
    <div
      className="absolute top-full left-0 right-0 mt-2 bg-surface-card border border-line rounded-2xl shadow-popover overflow-hidden z-50 animate-fade-in"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* ── Case 1: Chưa nhập từ khóa -> Hiển thị Lịch sử từ khóa ── */}
      {isSearchEmpty ? (
        <div className="p-4">
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-line-subtle">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
              <History className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
              <span>Tìm kiếm gần đây</span>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearAllHistory}
                className="inline-flex items-center gap-1 text-xs font-semibold text-status-danger-text hover:text-status-danger-strong hover:underline transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Xóa tất cả</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="py-5 text-center text-ink-subtle text-xs">
              <p>Chưa có lịch sử tìm kiếm nào</p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto pr-1">
              {history.map((keyword, index) => (
                <div
                  key={index}
                  className="group inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 bg-canvas hover:bg-brand-50 border border-line hover:border-brand-200 rounded-xl text-xs text-ink-secondary hover:text-brand-700 transition-colors cursor-pointer"
                  onClick={() => onSelectKeyword(keyword)}
                >
                  <History
                    className="w-3.5 h-3.5 text-ink-subtle group-hover:text-brand-700 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-medium truncate max-w-[180px]">{keyword}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveHistoryItem(keyword);
                    }}
                    className="w-5 h-5 flex items-center justify-center text-ink-subtle hover:text-status-danger-text hover:bg-status-danger-bg rounded-md transition-colors cursor-pointer"
                    title="Xóa từ khóa này"
                    aria-label={`Xóa từ khóa ${keyword}`}
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* ── Case 2: Đã nhập từ khóa -> Gợi ý tìm kiếm API ── */
        <div className="p-3">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-line-subtle px-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
              <Sparkles className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
              <span>Gợi ý sản phẩm ({suggestions.length})</span>
            </div>
            {loading && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-brand-700">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Đang tìm...</span>
              </div>
            )}
          </div>

          {loading && suggestions.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-brand-700 mx-auto" aria-hidden="true" />
              <p className="text-xs text-ink-subtle">Đang tìm sản phẩm phù hợp...</p>
            </div>
          ) : suggestions.length === 0 ? (
            <div className="py-8 text-center px-4 space-y-2">
              <Package className="w-8 h-8 text-line-strong mx-auto" aria-hidden="true" />
              <p className="text-xs text-ink-muted">
                Không tìm thấy sản phẩm nào khớp với từ khóa{' '}
                <strong className="text-ink">"{searchTerm}"</strong>
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line-subtle max-h-80 overflow-y-auto pr-1">
              {suggestions.map((item) => (
                <div
                  key={item.MaSanPham}
                  onClick={() => handleProductClick(item)}
                  className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-canvas transition-colors cursor-pointer group"
                >
                  <div className="w-12 h-12 rounded-xl bg-white border border-line-subtle shrink-0 overflow-hidden flex items-center justify-center p-1.5">
                    {item.Anh ? (
                      <img
                        src={item.Anh}
                        alt={item.TenSanPham}
                        className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <Package className="w-5 h-5 text-ink-subtle" aria-hidden="true" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-semibold text-ink group-hover:text-brand-700 transition-colors truncate">
                      {item.TenSanPham}
                    </h4>
                    <p className="font-display text-xs font-bold text-accent-600 tabular-nums mt-0.5">
                      {formatVND(item.Gia)}
                    </p>
                  </div>

                  <div className="text-ink-subtle group-hover:text-brand-700 transition-colors p-1.5 shrink-0">
                    <ArrowRight
                      className="w-4 h-4 group-hover:translate-x-0.5 transition-transform"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Quick Search Action */}
          <div className="mt-2 pt-2 border-t border-line-subtle">
            <button
              type="button"
              onClick={() => onSelectKeyword(searchTerm)}
              className="w-full py-2.5 px-3 bg-canvas hover:bg-brand-50 text-brand-700 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="truncate">Xem tất cả kết quả cho "{searchTerm}"</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SearchDropdown;
