import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { Search, X, Plus, Scale } from 'lucide-react';
import { useCompare } from '../../context/CompareContext';
import api from '../../services/api';

const CompareDock = () => {
  const location = useLocation();
  const {
    compareItems,
    isDockCollapsed,
    setIsDockCollapsed,
    addToCompare,
    removeFromCompare,
    goToCompare,
  } = useCompare();

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [allProducts, setAllProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

  useEffect(() => {
    if (isSearchOpen && allProducts.length === 0) {
      setLoadingProducts(true);
      api
        .get('/products?limit=100')
        .then((res) => {
          if (res.data?.success) {
            setAllProducts(res.data.data || []);
          }
        })
        .catch((err) => console.error('Failed to load products for compare search:', err))
        .finally(() => setLoadingProducts(false));
    }
  }, [isSearchOpen, allProducts.length]);

  const filteredProducts = useMemo(() => {
    const comparedIds = compareItems.map((item) => Number(item.id));
    let list = allProducts.filter((p) => !comparedIds.includes(Number(p.MaSanPham)));

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((p) => p.TenSanPham.toLowerCase().includes(q));
    }
    return list;
  }, [allProducts, compareItems, searchQuery]);

  const isHiddenRoute =
    location.pathname === '/compare' || location.pathname.startsWith('/admin');
  if (isHiddenRoute) {
    return null;
  }

  const hasItems = compareItems.length > 0;
  const isVisible = hasItems && !isDockCollapsed;
  const canCompare = compareItems.length >= 2;

  const handleOpenSearch = () => {
    setSearchQuery('');
    setIsSearchOpen(true);
  };

  const handleCloseSearch = () => {
    setIsSearchOpen(false);
  };

  const handleSelectProduct = (product) => {
    const success = addToCompare(product);
    if (success) {
      setIsSearchOpen(false);
    }
  };

  const formatVND = (price) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price || 0);

  return createPortal(
    <>
      {/* ── Search Compare Backdrop ── */}
      <div
        id="searchCompareBackdrop"
        onClick={handleCloseSearch}
        aria-hidden="true"
        className={`fixed inset-0 z-[1050] bg-ink/45 transition-opacity duration-500 ease-smooth ${
          isSearchOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* ── Search Compare Modal ── */}
      <div
        id="searchCompareModal"
        role="dialog"
        aria-modal="true"
        aria-label="Tìm sản phẩm so sánh"
        className={`fixed bottom-44 left-1/2 -translate-x-1/2 z-[1051] w-[860px] max-w-[95vw] h-[480px] max-h-[72vh] bg-surface-card border border-line rounded-2xl shadow-modal flex flex-col overflow-hidden transition-all duration-500 ease-smooth ${
          isSearchOpen
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 scale-95 translate-y-4 pointer-events-none'
        }`}
      >
        {/* Search Header */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-line shrink-0">
          <Search className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden="true" />
          <input
            type="text"
            id="searchCompareInput"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm sản phẩm muốn thêm vào so sánh..."
            className="w-full outline-none border-none text-sm text-ink placeholder:text-ink-subtle bg-transparent"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-7 h-7 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle flex items-center justify-center cursor-pointer"
              title="Xóa tìm kiếm"
              aria-label="Xóa từ khóa"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={handleCloseSearch}
            className="w-8 h-8 rounded-xl text-ink-muted hover:text-ink hover:bg-surface-subtle flex items-center justify-center cursor-pointer shrink-0"
            title="Đóng"
            aria-label="Đóng cửa sổ tìm sản phẩm"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Results List */}
        <div
          id="searchCompareResults"
          className="flex-1 overflow-y-auto px-4 divide-y divide-line-subtle"
        >
          {loadingProducts ? (
            <div className="text-center text-ink-muted py-12 text-sm">Đang tải sản phẩm...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="text-center text-ink-subtle py-12 text-sm">
              Không tìm thấy sản phẩm nào phù hợp
            </div>
          ) : (
            filteredProducts.map((p) => {
              const imgUrl = p.Anh || '/assets/images/placeholder.jpg';
              return (
                <div
                  key={p.MaSanPham}
                  className="flex justify-between items-center py-3 gap-4"
                >
                  <div className="flex gap-3 items-center min-w-0 flex-1">
                    <div className="w-12 h-12 rounded-xl bg-white border border-line-subtle p-1 flex items-center justify-center shrink-0">
                      <img
                        src={imgUrl}
                        alt={p.TenSanPham}
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src =
                            'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=500&auto=format&fit=crop&q=80';
                        }}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate" title={p.TenSanPham}>
                        {p.TenSanPham}
                      </p>
                      <p className="font-display text-sm font-bold text-accent-600 tabular-nums mt-0.5">
                        {formatVND(p.Gia)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectProduct(p)}
                    className="px-4 h-9 rounded-xl bg-brand-50 hover:bg-brand-700 text-brand-700 hover:text-white border border-brand-200 hover:border-brand-700 text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                  >
                    Chọn
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ── Compare Bottom Bar Dock ── */}
      <div
        id="compareDock"
        className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[1000] w-[860px] max-w-[95vw] bg-surface-card border border-line rounded-2xl shadow-modal p-3 transition-all duration-500 ease-smooth ${
          isVisible
            ? 'translate-y-0 opacity-100 pointer-events-auto'
            : 'translate-y-[140%] opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
          {/* 3 Compare Slots */}
          <div id="compareSlotsContainer" className="grid grid-cols-3 gap-2.5 flex-1 min-w-[260px]">
            {[0, 1, 2].map((idx) => {
              if (idx < compareItems.length) {
                const item = compareItems[idx];
                return (
                  <div
                    key={item.id ?? idx}
                    className="relative bg-white border border-line rounded-xl p-2.5 h-[108px] flex flex-col items-center justify-center text-center"
                  >
                    <img
                      src={item.img || '/assets/images/placeholder.jpg'}
                      alt={item.name}
                      className="w-12 h-12 object-contain mb-1.5"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src =
                          'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=500&auto=format&fit=crop&q=80';
                      }}
                    />
                    <span className="text-[11px] font-semibold text-ink line-clamp-2 leading-tight">
                      {item.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFromCompare(item.id)}
                      className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-surface-card border border-line-strong text-ink-muted hover:text-status-danger-text hover:border-status-danger-border flex items-center justify-center transition-colors cursor-pointer shadow-xs"
                      title="Xóa khỏi so sánh"
                      aria-label={`Xóa ${item.name} khỏi so sánh`}
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                );
              }

              return (
                <button
                  key={`empty-${idx}`}
                  type="button"
                  onClick={handleOpenSearch}
                  className="bg-canvas hover:bg-brand-50/50 border border-dashed border-line-strong hover:border-brand-400 rounded-xl p-2.5 h-[108px] flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer group"
                  title="Bấm để chọn sản phẩm so sánh"
                >
                  <Plus
                    className="w-5 h-5 text-ink-subtle group-hover:text-brand-700 transition-colors"
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-medium text-ink-muted group-hover:text-brand-700">
                    Thêm sản phẩm
                  </span>
                </button>
              );
            })}
          </div>

          {/* Action Box */}
          <div className="flex flex-col justify-center gap-2.5 w-full sm:w-52 shrink-0 px-1">
            <p id="compareCountText" className="text-xs font-bold text-ink tabular-nums">
              Đã chọn {compareItems.length}/3 sản phẩm
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsSearchOpen(false);
                  setIsDockCollapsed(true);
                }}
                className="flex-1 h-10 rounded-xl border border-line-strong bg-surface-card hover:bg-surface-subtle text-ink-secondary text-xs font-semibold transition-colors cursor-pointer"
              >
                Thu gọn
              </button>
              <button
                id="globalSubmitBtn"
                type="button"
                onClick={goToCompare}
                disabled={!canCompare}
                className="flex-1 h-10 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-bold disabled:bg-surface-subtle disabled:text-ink-subtle disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                So sánh
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Compare Collapsed Bubble ── */}
      <button
        type="button"
        id="compareCollapsedBubble"
        onClick={() => setIsDockCollapsed(false)}
        className={`fixed bottom-6 left-4 sm:left-6 z-[1000] inline-flex items-center gap-2 px-4 h-11 rounded-2xl bg-surface-card border border-line shadow-popover hover:border-brand-300 text-ink transition-all duration-500 ease-smooth cursor-pointer ${
          hasItems && isDockCollapsed
            ? 'scale-100 translate-y-0 opacity-100 pointer-events-auto'
            : 'scale-90 translate-y-3 opacity-0 pointer-events-none'
        }`}
        title="Nhấn để mở thanh so sánh"
      >
        <Scale className="w-4 h-4 text-brand-700" aria-hidden="true" />
        <span className="text-xs font-semibold text-ink">So sánh</span>
        <span
          id="compareBubbleCount"
          className="px-1.5 py-0.5 rounded-full bg-brand-700 text-white text-[11px] font-bold tabular-nums"
        >
          {compareItems.length}
        </span>
      </button>
    </>,
    document.body
  );
};

export default CompareDock;
