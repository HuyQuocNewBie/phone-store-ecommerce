import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Heart,
  ArrowRight,
  ShoppingCart,
  Star,
  Smartphone,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useWishlist } from '../../context/WishlistContext';
import { useCart } from '../../context/CartContext';

/* ─── Skeleton Card ───────────────────────────────────────────────────────── */
const WishlistSkeleton = () => (
  <div className="flex flex-col justify-between rounded-2xl bg-surface-card border border-line overflow-hidden animate-pulse">
    <div className="w-full aspect-square bg-white border-b border-line-subtle p-4 flex items-center justify-center">
      <div className="w-3/4 h-3/4 bg-canvas rounded-xl" />
    </div>
    <div className="p-3 sm:p-3.5 space-y-2.5">
      <div className="h-4 bg-canvas rounded w-5/6" />
      <div className="h-4 bg-canvas rounded w-1/2" />
      <div className="h-5 bg-canvas rounded w-2/3 mt-1" />
      <div className="pt-2.5 border-t border-line-subtle">
        <div className="h-9 w-full bg-canvas rounded-xl" />
      </div>
    </div>
  </div>
);

/* ─── Empty State ─────────────────────────────────────────────────────────── */
const EmptyWishlist = () => {
  const navigate = useNavigate();
  return (
    <div className="bg-surface-card rounded-2xl border border-line p-10 sm:p-14 text-center shadow-card">
      <div className="w-14 h-14 rounded-2xl bg-brand-50 text-brand-700 border border-brand-200 flex items-center justify-center mx-auto mb-4">
        <Heart className="w-7 h-7" aria-hidden="true" />
      </div>

      <h2 className="font-display text-lg sm:text-xl font-bold text-ink tracking-tight">
        Danh sách yêu thích đang trống
      </h2>
      <p className="text-sm text-ink-secondary max-w-md mx-auto mt-1.5 mb-6 leading-relaxed">
        Nhấn vào biểu tượng trái tim trên sản phẩm bạn quan tâm để lưu lại, so sánh giá và đặt mua nhanh bất cứ lúc nào.
      </p>

      <button
        type="button"
        onClick={() => navigate('/products')}
        className="inline-flex items-center justify-center gap-2 h-11 px-6 bg-brand-700 hover:bg-brand-800 active:scale-[0.99] text-white rounded-xl text-sm font-semibold shadow-sm transition-all duration-300 ease-smooth cursor-pointer"
      >
        <span>Khám phá sản phẩm</span>
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
};

/* ─── WishlistPage ────────────────────────────────────────────────────────── */
/**
 * WishlistPage — Trang Sản phẩm yêu thích tích hợp trong AccountLayout.
 * Giữ nguyên 100% WishlistContext (wishlistItems, toggleWishlist) & CartContext (addToCart).
 */
const WishlistPage = () => {
  const navigate = useNavigate();
  const { wishlistItems, toggleWishlist, loading } = useWishlist();
  const { addToCart } = useCart();
  const [addingId, setAddingId] = useState(null);

  const count = wishlistItems.length;

  const formatVND = (price) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price || 0);

  const handleRemoveWishlist = (e, item) => {
    e.stopPropagation();
    toggleWishlist(item);
  };

  const handleQuickAddToCart = async (e, item) => {
    e.stopPropagation();
    const productId = item.MaSanPham ?? item.id ?? item.product_id;
    const isOutOfStock = item.TonKho !== undefined && Number(item.TonKho) <= 0;
    if (!productId || isOutOfStock || addingId) return;

    try {
      setAddingId(productId);
      const res = await addToCart(
        productId,
        1,
        item.DungLuong || null,
        item.MauSac || null
      );
      if (res?.success) {
        toast.success('Đã thêm sản phẩm vào giỏ hàng!');
      } else {
        toast.error(res?.message || 'Không thể thêm vào giỏ hàng.');
      }
    } catch {
      toast.error('Có lỗi xảy ra khi thêm vào giỏ hàng.');
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* ── Header trang ── */}
      <div className="bg-surface-card rounded-2xl border border-line p-5 sm:p-6 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center flex-wrap gap-2.5">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-ink tracking-tight">
              Sản phẩm yêu thích
            </h1>
            {!loading && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-canvas text-ink-secondary border border-line text-xs font-semibold tabular-nums">
                {count} sản phẩm
              </span>
            )}
          </div>
          <p className="text-sm text-ink-secondary mt-1">
            Lưu trữ các thiết bị bạn quan tâm để xem nhanh thông số hoặc thêm vào giỏ hàng.
          </p>
        </div>

        {!loading && count > 0 && (
          <button
            type="button"
            onClick={() => navigate('/products')}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-line bg-surface-card hover:border-brand-300 hover:text-brand-700 hover:bg-brand-50/50 text-ink-secondary text-sm font-semibold transition-all duration-300 ease-smooth cursor-pointer shrink-0 w-full sm:w-auto whitespace-nowrap"
          >
            <span>Xem thêm sản phẩm</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* ── Danh sách sản phẩm ── */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <WishlistSkeleton key={i} />
          ))}
        </div>
      ) : count === 0 ? (
        <EmptyWishlist />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {wishlistItems.map((item) => {
            const productId = item.MaSanPham ?? item.id ?? item.product_id;
            const isOutOfStock = item.TonKho !== undefined && Number(item.TonKho) <= 0;
            const isAdding = addingId === productId;
            const avgRating = Number(item.diemTrungBinh ?? item.avgRating ?? 0);
            const currentPrice = Number(item.Gia) || 0;
            const originalPrice = Number(item.GiaGoc ?? item.GiaNiemYet ?? 0);
            const computedDiscount =
              Number(item.PhanTramGiam) > 0
                ? Math.round(Number(item.PhanTramGiam))
                : originalPrice > currentPrice && currentPrice > 0
                  ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
                  : 0;

            return (
              <article
                key={productId}
                onClick={() => navigate(`/products/${productId}`)}
                className="group flex flex-col justify-between rounded-2xl bg-surface-card border border-line hover:border-brand-300 hover:-translate-y-1 hover:shadow-card-hover transition-all duration-300 ease-smooth overflow-hidden cursor-pointer"
              >
                {/* 1. Khung ảnh nền trắng tinh — không lớp phủ xám, không badge Chính hãng */}
                <div className="relative w-full aspect-square bg-white flex items-center justify-center p-3 sm:p-4 border-b border-line-subtle overflow-hidden">
                  {computedDiscount > 0 && (
                    <span className="absolute top-2.5 left-2.5 z-10 inline-flex items-center px-2 py-0.5 rounded-lg bg-accent-600 text-white text-[11px] font-bold tabular-nums">
                      -{computedDiscount}%
                    </span>
                  )}

                  {isOutOfStock && (
                    <span className="absolute bottom-2.5 left-2.5 z-10 inline-flex items-center px-2 py-0.5 rounded-lg bg-status-danger-bg text-status-danger-text border border-status-danger-border text-[11px] font-bold">
                      Hết hàng
                    </span>
                  )}

                  {/* Nút bỏ yêu thích */}
                  <button
                    type="button"
                    onClick={(e) => handleRemoveWishlist(e, item)}
                    aria-label={`Bỏ yêu thích ${item.TenSanPham}`}
                    title="Bỏ khỏi danh sách yêu thích"
                    className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-white border border-line text-status-danger hover:bg-status-danger-bg hover:border-status-danger-border flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs"
                  >
                    <Heart className="w-4 h-4 fill-current" aria-hidden="true" />
                  </button>

                  {item.Anh ? (
                    <img
                      src={item.Anh}
                      alt={item.TenSanPham}
                      loading="lazy"
                      className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-500 ease-smooth"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src =
                          'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=500&auto=format&fit=crop&q=80';
                      }}
                    />
                  ) : (
                    <Smartphone className="w-10 h-10 text-line-strong" aria-hidden="true" />
                  )}
                </div>

                {/* 2. Thông tin & Hành động */}
                <div className="p-3 sm:p-3.5 flex flex-col flex-1 justify-between gap-2.5">
                  <div>
                    <h2
                      className="font-display text-[13px] sm:text-sm font-bold text-ink group-hover:text-brand-700 transition-colors duration-200 line-clamp-2 leading-snug min-h-[2.35rem]"
                      title={item.TenSanPham}
                    >
                      {item.TenSanPham}
                    </h2>

                    <div className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                      <span className="font-display text-sm sm:text-base font-extrabold text-accent-600 tabular-nums tracking-tight">
                        {formatVND(currentPrice)}
                      </span>
                      {originalPrice > currentPrice && (
                        <span className="text-[11px] font-medium text-ink-subtle line-through tabular-nums">
                          {formatVND(originalPrice)}
                        </span>
                      )}
                    </div>

                    {avgRating > 0 && (
                      <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-ink-secondary">
                        <Star
                          className="w-3.5 h-3.5 text-status-warning fill-status-warning shrink-0"
                          aria-hidden="true"
                        />
                        <span className="tabular-nums">{avgRating.toFixed(1)}</span>
                      </div>
                    )}
                  </div>

                  {/* Nút Thêm nhanh vào giỏ hàng */}
                  <div className="pt-2.5 border-t border-line-subtle">
                    <button
                      type="button"
                      onClick={(e) => handleQuickAddToCart(e, item)}
                      disabled={isOutOfStock || isAdding}
                      className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-all duration-200 cursor-pointer disabled:bg-canvas disabled:text-ink-muted disabled:border disabled:border-line disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      {isAdding ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <ShoppingCart className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">
                        {isOutOfStock ? 'Hết hàng' : isAdding ? 'Đang thêm...' : 'Thêm vào giỏ'}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default WishlistPage;
