import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, Star, Smartphone } from 'lucide-react';
import { useWishlist } from '../../context/WishlistContext';

/**
 * ProductCard — SmartZone Unified Design System
 * Tinh gọn, hiện đại: tập trung vào hình ảnh sản phẩm, tên phiên bản, giá bán,
 * mức giảm giá (nếu có), điểm đánh giá thực tế và nút yêu thích.
 */
const ProductCard = ({ product, item, onAddToCart, onBuyNow }) => {
  const navigate = useNavigate();
  const { isWished, toggleWishlist } = useWishlist();
  const data = product || item;

  if (!data) return null;

  const productId = data.MaSanPham ?? data.id;
  const isOutOfStock = data.TonKho !== undefined && data.TonKho <= 0;
  const isLiked = isWished(productId) === true;
  const avgRating = Number(data.diemTrungBinh ?? data.avgRating ?? 0);

  const currentPrice = Number(data.Gia) || 0;
  const originalPrice = Number(data.GiaGoc ?? data.GiaNiemYet ?? 0);
  const computedDiscount =
    Number(data.PhanTramGiam) > 0
      ? Math.round(Number(data.PhanTramGiam))
      : originalPrice > currentPrice && currentPrice > 0
        ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
        : 0;

  const formatVND = (price) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price || 0);

  const handleWishlistClick = (e) => {
    e.stopPropagation();
    toggleWishlist(data);
  };

  void onAddToCart;
  void onBuyNow;

  return (
    <article
      onClick={() => navigate(`/products/${productId}`)}
      className="group flex flex-col justify-between p-3 sm:p-4 rounded-2xl bg-surface-card border border-line hover:border-brand-300 hover:-translate-y-1 hover:shadow-card-hover transition-all duration-300 ease-smooth relative cursor-pointer"
    >
      <div className="flex flex-col">
        {/* 1. Hình ảnh sản phẩm — nền trắng thuần khiết */}
        <div className="w-full aspect-square flex items-center justify-center p-3 sm:p-4 relative overflow-hidden bg-white rounded-xl mb-3">
          {computedDiscount > 0 && (
            <span className="absolute top-2 left-2 z-10 inline-flex items-center px-2 py-0.5 rounded-lg bg-accent-600 text-white text-[11px] font-bold tabular-nums">
              -{computedDiscount}%
            </span>
          )}

          {data.Anh ? (
            <img
              src={data.Anh}
              alt={data.TenSanPham}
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

          {isOutOfStock && (
            <span className="absolute bottom-2 left-2 z-10 inline-flex items-center px-2 py-0.5 rounded-lg bg-status-danger-bg text-status-danger-text border border-status-danger-border text-[11px] font-bold">
              Hết hàng
            </span>
          )}
        </div>

        {/* 2. Tên sản phẩm / phiên bản */}
        <h3
          className="font-display text-[13px] sm:text-[15px] font-bold text-ink group-hover:text-brand-700 transition-colors duration-300 ease-smooth line-clamp-2 leading-snug min-h-[2.4rem] sm:min-h-[2.6rem]"
          title={data.TenSanPham}
        >
          {data.TenSanPham}
        </h3>
      </div>

      {/* 3. Giá bán, Mức giảm & Đánh giá / Yêu thích */}
      <div className="mt-3 pt-2.5 sm:pt-3 border-t border-line-subtle">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-display text-sm sm:text-lg font-extrabold text-accent-600 tabular-nums tracking-tight">
            {formatVND(currentPrice)}
          </span>
          {originalPrice > currentPrice && (
            <span className="text-[11px] sm:text-xs font-medium text-ink-subtle line-through tabular-nums">
              {formatVND(originalPrice)}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between mt-1.5 sm:mt-2 min-h-[32px]">
          {avgRating > 0 ? (
            <div
              className="inline-flex items-center gap-1 text-xs font-semibold text-ink-secondary"
              title={`Đánh giá trung bình ${avgRating.toFixed(1)}/5`}
            >
              <Star
                className="w-3.5 h-3.5 text-status-warning fill-status-warning shrink-0"
                aria-hidden="true"
              />
              <span className="tabular-nums">{avgRating.toFixed(1)}</span>
            </div>
          ) : (
            <span aria-hidden="true" />
          )}

          <button
            type="button"
            id={`btn-wishlist-${productId}`}
            onClick={handleWishlistClick}
            className="group/btn w-8 h-8 sm:w-9 sm:h-9 -mr-1.5 rounded-xl flex items-center justify-center hover:bg-status-danger-bg active:scale-95 transition-all duration-300 ease-smooth cursor-pointer"
            title={isLiked ? 'Bỏ yêu thích' : 'Yêu thích'}
            aria-label={isLiked ? 'Bỏ yêu thích' : 'Yêu thích'}
            aria-pressed={isLiked}
          >
            <Heart
              key={isLiked ? 'liked' : 'unliked'}
              aria-hidden="true"
              className={`w-[18px] h-[18px] transition-colors duration-300 ease-smooth ${
                isLiked
                  ? 'text-status-danger fill-status-danger animate-tiktok-heart'
                  : 'text-ink-subtle group-hover/btn:text-status-danger'
              }`}
            />
          </button>
        </div>
      </div>
    </article>
  );
};

export default ProductCard;
