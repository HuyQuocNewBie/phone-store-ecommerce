import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ShieldCheck,
  Truck,
  RefreshCw,
  CreditCard,
  ArrowRight,
  ChevronRight,
  Smartphone,
  Laptop,
  Tablet,
  Cpu,
  Wifi,
  Zap,
  Gamepad2,
  PackageX,
} from 'lucide-react';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import HeroBanner from '../../components/user/HeroBanner';
import ProductCard from '../../components/user/ProductCard';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';

const SERVICE_POLICIES = [
  {
    id: 'authentic',
    icon: ShieldCheck,
    iconBg: 'bg-brand-50 text-brand-700',
    title: '100% Chính hãng',
    desc: 'Bảo hành 12 – 24 tháng chính ngạch',
  },
  {
    id: 'shipping',
    icon: Truck,
    iconBg: 'bg-status-success-bg text-status-success-strong',
    title: 'Giao hàng nhanh',
    desc: 'Vận chuyển an toàn, kiểm tra trước khi nhận',
  },
  {
    id: 'exchange',
    icon: RefreshCw,
    iconBg: 'bg-brand-50 text-brand-700',
    title: '30 ngày 1 đổi 1',
    desc: 'Hỗ trợ đổi mới khi có lỗi phần cứng',
  },
  {
    id: 'installment',
    icon: CreditCard,
    iconBg: 'bg-accent-50 text-accent-700',
    title: 'Thanh toán linh hoạt',
    desc: 'Hỗ trợ COD, VNPay, ZaloPay & đa voucher',
  },
];

const BRAND_ICONS = [Laptop, Smartphone, Tablet, Cpu, Wifi, Zap, Gamepad2];

const TECH_POSTS = [
  {
    id: 'post-1',
    tag: 'Đánh giá',
    tagClass: 'bg-brand-50 text-brand-700 border-brand-200',
    date: '24/10/2025',
    readTime: '5 phút đọc',
    title: 'Đánh giá chi tiết nút Camera Control trên iPhone 16 Pro: Trải nghiệm chụp ảnh mới',
    excerpt:
      'Trải nghiệm thực tế phím bấm điện dung mới của Apple sau 2 tuần: Nhanh hơn, chính xác hơn và thuận tiện khi quay chụp.',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDF5PuI_MKuVe1Yb9W5GZ6D3hVzzmujhVESqDytJlq-YQFbj64kkMB93lVa4FvBzj_y7jREDiAB1xFmyCz7Sl9N1pywAcmjL3ZMkVVzwmfchdKoIFKChd6NlMEK4aRtss50BjN7PcRVMpmxfEfWXSZm3I8nw7QOxTkcw4BotIB8FJJbMriTLev9vavklvy_-fWkJhER8D-q727ONJsBWtYuvB7qNfdpks0c8bhudT1erDGMXPefzFL8',
  },
  {
    id: 'post-2',
    tag: 'Mẹo & Thủ thuật',
    tagClass: 'bg-status-success-bg text-status-success-text border-status-success-border',
    date: '22/10/2025',
    readTime: '4 phút đọc',
    title: 'Top 5 tính năng Galaxy AI hữu ích nhất cho công việc hằng ngày',
    excerpt:
      'Khoanh tròn để tìm kiếm, tóm tắt ghi chú cuộc họp tức thì và phiên dịch trực tiếp ngay trên điện thoại.',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBBhogMxY9PMDq8PKbHOpyQAB1nbX3wD8nEwHRiWTfWCYMskCRwub-i7Ce-ZgxByBFQgu-YkCtoeUrCUqhVjh2-YqRJf4rZTeM0Dcd1IrHPmk3eHwGIuSy3Zn6JI_tH39Exq7OcKlhzcGR9mGHqFw3kzmwC3Lreemknb4IkgMHd-kJgA517VhZLTt_mE8JaTli6dUoXYanG-9LNf96JIduP4WVSBJfUxWlsa4p46zUv2B35kPHFogB-',
  },
  {
    id: 'post-3',
    tag: 'So sánh',
    tagClass: 'bg-accent-50 text-accent-700 border-accent-200',
    date: '19/10/2025',
    readTime: '6 phút đọc',
    title: 'So sánh chất ảnh Leica trên Xiaomi 14T Series và Smart HDR trên iPhone 15',
    excerpt:
      'Điểm khác biệt rõ rệt về tương phản ánh sáng, màu da chân dung và tốc độ xử lý ảnh giữa hai phong cách nhiếp ảnh.',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBi2SScxqW3aL9Mgq9wHdEhHt0fDTNIL05KDVBB7bELLwUFXHqcYVbJ_-VQgdMsUigXNbz6-liCcILv06nKrQ1GA4S43a3E6LpFiV5qmM_LMQMztbgSCqBHclJ4Z58mw1Mj4K8iZMAnIQN7RtV5vGLwNk32SBG2KA5CSkX_lx1Q9KSSf0YZmt4QNQPdWa2049GAFuWnIbg3igqYX32ZOx6zmfyyUkeSg9yWmzXaC9HeWa2g-aKBcoFk',
  },
];

const HomePage = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { addToCart } = useCart();

  // Dynamic Hero Banner States
  const [banners, setBanners] = useState([]);
  const [loadingBanners, setLoadingBanners] = useState(true);

  // Dynamic Data States
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [categories, setCategories] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [loadingManufacturers, setLoadingManufacturers] = useState(true);

  // Fetch Banner đang kích hoạt từ GET /api/v1/banners/active
  useEffect(() => {
    setLoadingBanners(true);
    api
      .get('/banners/active')
      .then((res) => {
        if (res.data?.success) {
          const activeBanners = Array.isArray(res.data.data) ? res.data.data : [];
          setBanners(activeBanners);
        }
      })
      .catch(() => {
        setBanners([]);
      })
      .finally(() => setLoadingBanners(false));
  }, []);

  // Fetch Danh mục sản phẩm (Categories)
  useEffect(() => {
    api
      .get('/categories')
      .then((res) => {
        if (res.data?.success) {
          setCategories(res.data.data || []);
        }
      })
      .catch(() => {
        api
          .get('/products/categories')
          .then((res) => {
            if (res.data?.success) setCategories(res.data.data || []);
          })
          .catch(() => {});
      });
  }, []);

  // Fetch Sản phẩm nổi bật (Featured Products)
  useEffect(() => {
    setLoadingProducts(true);
    api
      .get('/products', { params: { limit: 8, page: 1 } })
      .then((res) => {
        if (res.data?.success) {
          setProducts(res.data.data || []);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingProducts(false));
  }, []);

  // Fetch Danh sách Thương hiệu / Đối tác (Manufacturers)
  useEffect(() => {
    setLoadingManufacturers(true);
    api
      .get('/manufacturers')
      .then((res) => {
        if (res.data?.success) {
          setManufacturers(res.data.data || []);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingManufacturers(false));
  }, []);

  // Lưu ý định hành động và chuyển đến đăng nhập
  const saveIntentAndRedirectToLogin = (product, actionType) => {
    const pendingCart = {
      MaSanPham: product.MaSanPham,
      MaBienThe: product.MaBienThe || null,
      SoLuong: 1,
      DungLuong: product.DungLuong || null,
      MauSac: product.MauSac || null,
      TenSanPham: product.TenSanPham,
      action: actionType,
      returnUrl: window.location.pathname,
    };
    localStorage.setItem('smartzone_pending_cart', JSON.stringify(pendingCart));
    sessionStorage.removeItem('cart_action_intent');
    toast('Vui lòng đăng nhập để tiếp tục', { icon: '🔐', id: 'login-required', duration: 2500 });
    navigate('/login');
  };

  // Thêm vào giỏ hàng
  const handleAddToCart = async (product) => {
    if (!isAuthenticated) {
      saveIntentAndRedirectToLogin(product, 'add_to_cart');
      return;
    }
    if (product.TonKho !== undefined && product.TonKho <= 0) {
      toast.error('Sản phẩm đã hết hàng', { id: `out-of-stock-${product.MaSanPham}` });
      return;
    }
    try {
      const result = await addToCart(product.MaSanPham, 1);
      if (result.success) {
        toast.success(`Đã thêm "${product.TenSanPham}" vào giỏ hàng!`, {
          id: `add-cart-${product.MaSanPham}`,
          duration: 3000,
        });
      } else {
        toast.error(result.message || 'Không thể thêm vào giỏ hàng.', { id: 'cart-error' });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể thêm vào giỏ hàng.', {
        id: 'cart-error',
      });
    }
  };

  // Mua ngay
  const handleBuyNow = async (product) => {
    if (!isAuthenticated) {
      saveIntentAndRedirectToLogin(product, 'buy_now');
      return;
    }
    if (product.TonKho !== undefined && product.TonKho <= 0) {
      toast.error('Sản phẩm đã hết hàng', { id: `out-of-stock-${product.MaSanPham}` });
      return;
    }
    try {
      const result = await addToCart(product.MaSanPham, 1);
      if (result.success) {
        navigate('/cart');
      } else {
        toast.error(result.message || 'Không thể thêm vào giỏ hàng.', { id: 'cart-error' });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể thêm vào giỏ hàng.', {
        id: 'cart-error',
      });
    }
  };

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased flex flex-col">
      <Navbar />

      <main className="flex-1 w-full">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-12 space-y-12">
          {/* 1. Hero Showcase Area — Bố cục 2 cột (Banner chính 8/12 + 2 Banner phụ xếp dọc 4/12) */}
          <HeroBanner banners={banners} loading={loadingBanners} />

          {/* 2. Thanh cam kết chính sách dịch vụ (Single-strip segmented bar) */}
          <section
            aria-label="Chính sách cam kết SmartZone"
            className={`bg-surface-card border border-line rounded-2xl overflow-hidden ${
              !loadingBanners && banners.length === 0 ? 'mt-5' : ''
            }`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-line-subtle">
              {SERVICE_POLICIES.map((policy) => {
                const PolicyIcon = policy.icon;
                return (
                  <div
                    key={policy.id}
                    className="bg-surface-card p-4 sm:p-5 flex items-center gap-3.5"
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${policy.iconBg}`}
                    >
                      <PolicyIcon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-bold text-ink leading-snug">
                        {policy.title}
                      </h3>
                      <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{policy.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. Khối Điện Thoại Nổi Bật */}
          <section aria-labelledby="featured-products-heading">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
              <div>
                <h2
                  id="featured-products-heading"
                  className="font-display text-2xl sm:text-[28px] font-extrabold text-ink tracking-tight leading-tight"
                >
                  Điện thoại nổi bật
                </h2>
                <p className="text-sm text-ink-muted mt-1">
                  Sản phẩm chính hãng, giá minh bạch cùng đánh giá thực tế từ khách hàng.
                </p>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => navigate('/products')}
                  className="px-4 h-9 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold whitespace-nowrap transition-all duration-300 ease-smooth cursor-pointer shrink-0"
                >
                  Tất cả
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.MaLoaiSanPham}
                    type="button"
                    onClick={() =>
                      navigate(`/products?brand=${encodeURIComponent(cat.TenLoaiSanPham)}`)
                    }
                    className="px-4 h-9 rounded-xl bg-surface-card border border-line text-ink-secondary hover:border-brand-300 hover:text-brand-700 hover:bg-brand-50/50 text-xs font-semibold whitespace-nowrap transition-all duration-300 ease-smooth cursor-pointer shrink-0"
                  >
                    {cat.TenLoaiSanPham}
                  </button>
                ))}
              </div>
            </div>

            {/* Lưới sản phẩm */}
            {loadingProducts ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {[...Array(8)].map((_, i) => (
                  <div
                    key={i}
                    className="bg-surface-card border border-line rounded-2xl p-3 sm:p-4 space-y-3 animate-pulse"
                  >
                    <div className="w-full aspect-square bg-surface-subtle rounded-xl" />
                    <div className="h-4 bg-surface-subtle rounded w-4/5" />
                    <div className="h-4 bg-surface-subtle rounded w-1/2" />
                    <div className="h-6 bg-surface-subtle rounded w-3/5 pt-2" />
                  </div>
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="bg-surface-card border border-line rounded-2xl py-16 px-4 text-center">
                <PackageX className="w-10 h-10 text-line-strong mx-auto mb-3" aria-hidden="true" />
                <p className="text-sm font-semibold text-ink-secondary">
                  Chưa có sản phẩm nào để hiển thị
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {products.map((product) => (
                  <ProductCard
                    key={product.MaSanPham}
                    product={product}
                    onAddToCart={handleAddToCart}
                    onBuyNow={handleBuyNow}
                  />
                ))}
              </div>
            )}

            <div className="mt-7 flex justify-center">
              <button
                type="button"
                onClick={() => navigate('/products')}
                className="inline-flex items-center gap-2 px-6 h-11 rounded-xl bg-surface-card hover:bg-brand-700 text-brand-700 hover:text-white border border-brand-200 hover:border-brand-700 text-sm font-semibold transition-all duration-300 ease-smooth cursor-pointer"
              >
                <span>Xem thêm điện thoại khác</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* 4. Khối Thương Hiệu Phân Phối */}
          <section
            aria-labelledby="brands-heading"
            className="bg-surface-card border border-line rounded-2xl p-5 sm:p-7"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
              <div>
                <h2
                  id="brands-heading"
                  className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight"
                >
                  Thương hiệu phân phối chính hãng
                </h2>
                <p className="text-sm text-ink-muted mt-1 max-w-2xl">
                  Chọn nhanh theo nhà sản xuất để xem danh sách thiết bị và so sánh cấu hình.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/products')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800 hover:underline self-start sm:self-auto cursor-pointer"
              >
                <span>Khám phá danh mục</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {loadingManufacturers ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {[...Array(7)].map((_, i) => (
                  <div key={i} className="bg-surface-subtle rounded-xl h-20 animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {manufacturers.map((brand, idx) => {
                  const BrandIcon = BRAND_ICONS[idx % BRAND_ICONS.length];
                  return (
                    <button
                      key={brand.MaNhaSanXuat}
                      type="button"
                      onClick={() => navigate(`/products?manufacturer=${brand.MaNhaSanXuat}`)}
                      className="p-3.5 bg-canvas hover:bg-brand-50 border border-transparent hover:border-brand-200 hover:-translate-y-0.5 hover:shadow-card rounded-xl flex flex-col items-center justify-center gap-2 text-center transition-all duration-300 ease-smooth cursor-pointer group min-h-[84px]"
                    >
                      <BrandIcon
                        className="w-6 h-6 text-brand-700 group-hover:scale-110 transition-transform"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-bold text-ink group-hover:text-brand-700 transition-colors truncate max-w-full">
                        {brand.TenNhaSanXuat}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 5. Khối Tin Tức & Đánh Giá Công Nghệ */}
          <section aria-labelledby="tech-news-heading">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
              <div>
                <h2
                  id="tech-news-heading"
                  className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight"
                >
                  Tin tức &amp; Đánh giá công nghệ
                </h2>
                <p className="text-sm text-ink-muted mt-1">
                  Góc nhìn thực tế giúp bạn chọn đúng smartphone phù hợp nhu cầu sử dụng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/products')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800 hover:underline self-start sm:self-auto cursor-pointer"
              >
                <span>Khám phá sản phẩm</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {TECH_POSTS.map((post) => (
                <article
                  key={post.id}
                  onClick={() => navigate('/products')}
                  className="bg-surface-card border border-line hover:border-brand-300 rounded-2xl overflow-hidden transition-colors flex flex-col justify-between group cursor-pointer"
                >
                  <div>
                    <div className="w-full aspect-[16/10] overflow-hidden relative bg-surface-subtle">
                      <img
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                        alt={post.title}
                        loading="lazy"
                        src={post.image}
                      />
                      <span
                        className={`absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-surface-card/95 ${post.tagClass}`}
                      >
                        {post.tag}
                      </span>
                    </div>
                    <div className="p-5">
                      <div className="flex items-center gap-2 text-xs text-ink-subtle mb-2 tabular-nums">
                        <span>{post.date}</span>
                        <span aria-hidden="true">·</span>
                        <span>{post.readTime}</span>
                      </div>
                      <h3 className="font-display text-base font-bold text-ink group-hover:text-brand-700 transition-colors leading-snug line-clamp-2">
                        {post.title}
                      </h3>
                      <p className="text-sm text-ink-muted mt-2 line-clamp-2 leading-relaxed">
                        {post.excerpt}
                      </p>
                    </div>
                  </div>
                  <div className="px-5 pb-5">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 group-hover:underline">
                      <span>Xem thiết bị liên quan</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default HomePage;
