import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import ProductCard from '../../components/user/ProductCard';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';

const HomePage = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { addToCart } = useCart();

  // Dynamic Hero Banner Slider States
  const [banners, setBanners] = useState([]);
  const [loadingBanners, setLoadingBanners] = useState(true);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isBannerPaused, setIsBannerPaused] = useState(false);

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
          setCurrentSlide(0);
        }
      })
      .catch(() => {
        setBanners([]);
      })
      .finally(() => setLoadingBanners(false));
  }, []);

  // Tự động chuyển slide mỗi 4 giây
  useEffect(() => {
    if (banners.length <= 1 || isBannerPaused) return undefined;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % banners.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [banners.length, isBannerPaused]);

  const handlePrevSlide = useCallback(
    (e) => {
      e.stopPropagation();
      if (banners.length <= 1) return;
      setCurrentSlide((prev) => (prev === 0 ? banners.length - 1 : prev - 1));
    },
    [banners.length]
  );

  const handleNextSlide = useCallback(
    (e) => {
      e.stopPropagation();
      if (banners.length <= 1) return;
      setCurrentSlide((prev) => (prev + 1) % banners.length);
    },
    [banners.length]
  );

  const handleBannerClick = useCallback(
    (banner) => {
      const target = banner?.LienKetDich ? String(banner.LienKetDich).trim() : '';
      if (!target) return;
      if (target.startsWith('http://') || target.startsWith('https://')) {
        window.open(target, '_blank', 'noopener,noreferrer');
        return;
      }
      navigate(target.startsWith('/') ? target : `/${target}`);
    },
    [navigate]
  );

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
        // Dự phòng endpoint /products/categories nếu backend có cấu trúc cũ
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
    const intent = {
      product_id: product.MaSanPham,
      quantity: 1,
      action_type: actionType,
      product_name: product.TenSanPham,
      redirect_back: '/',
    };
    sessionStorage.setItem('cart_action_intent', JSON.stringify(intent));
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
      toast.error(err.response?.data?.message || 'Không thể thêm vào giỏ hàng.', { id: 'cart-error' });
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
      toast.error(err.response?.data?.message || 'Không thể thêm vào giỏ hàng.', { id: 'cart-error' });
    }
  };

  return (
    <div className="min-h-screen bg-surface font-body-md text-body-md text-on-surface antialiased flex flex-col">
      <Navbar />

      <main className="w-full bg-surface min-h-screen">
        <div className="flex flex-col w-full">
          <div className="max-w-container-max mx-auto px-gutter-desktop w-full pb-unit-3xl">
            {/* 1. Hero Showcase Area — Ẩn hoàn toàn khi không có banner kích hoạt */}
            {(() => {
              if (!loadingBanners && banners.length === 0) return null;
              return (
                <section className="grid grid-cols-12 gap-unit-md pt-unit-md pb-unit-xl">
                  {/* Dynamic Promotional Banner Slider (16:5) */}
                  <div
                    className="col-span-12 relative rounded-2xl overflow-hidden shadow-md bg-surface-container-lowest group aspect-[16/6] sm:aspect-[16/5]"
                    onMouseEnter={() => setIsBannerPaused(true)}
                    onMouseLeave={() => setIsBannerPaused(false)}
                  >
                    {loadingBanners ? (
                      <div className="w-full h-full bg-surface-container animate-pulse flex items-center justify-center">
                        <span className="text-sm font-medium text-on-surface-variant">
                          Đang tải banner...
                        </span>
                      </div>
                    ) : (
                      <>
                        {/* Sliding Track */}
                        <div
                          className="flex w-full h-full transition-transform duration-500 ease-out"
                          style={{ transform: `translateX(-${currentSlide * 100}%)` }}
                        >
                          {banners.map((banner) => {
                            const hasLink = Boolean(
                              banner.LienKetDich && String(banner.LienKetDich).trim()
                            );
                            return (
                              <div
                                key={banner.MaBanner}
                                onClick={() => handleBannerClick(banner)}
                                role={hasLink ? 'button' : undefined}
                                tabIndex={hasLink ? 0 : undefined}
                                onKeyDown={(e) => {
                                  if (hasLink && (e.key === 'Enter' || e.key === ' ')) {
                                    e.preventDefault();
                                    handleBannerClick(banner);
                                  }
                                }}
                                className={`w-full h-full shrink-0 relative select-none ${
                                  hasLink ? 'cursor-pointer' : 'cursor-default'
                                }`}
                              >
                                <img
                                  src={banner.HinhAnh}
                                  alt={banner.TieuDe || 'Banner quảng cáo'}
                                  className="w-full h-full object-cover"
                                />
                                {(banner.TieuDe || banner.MoTaNgan) && (
                                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent px-4 sm:px-8 pt-10 pb-8 sm:pb-9 pointer-events-none">
                                    {banner.TieuDe && (
                                      <h2 className="text-white font-bold text-base sm:text-2xl leading-snug drop-shadow-sm line-clamp-1">
                                        {banner.TieuDe}
                                      </h2>
                                    )}
                                    {banner.MoTaNgan && (
                                      <p className="text-white/90 text-xs sm:text-sm mt-1 max-w-2xl line-clamp-1 sm:line-clamp-2 drop-shadow-sm">
                                        {banner.MoTaNgan}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Nút mũi tên Trái / Phải */}
                        {banners.length > 1 && (
                          <>
                            <button
                              type="button"
                              aria-label="Banner trước"
                              onClick={handlePrevSlide}
                              className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-900/45 hover:bg-slate-900/75 text-white backdrop-blur-xs flex items-center justify-center transition-all opacity-80 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer shadow-md"
                            >
                              <ChevronLeft className="w-5 h-5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Banner tiếp theo"
                              onClick={handleNextSlide}
                              className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-900/45 hover:bg-slate-900/75 text-white backdrop-blur-xs flex items-center justify-center transition-all opacity-80 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer shadow-md"
                            >
                              <ChevronRight className="w-5 h-5" />
                            </button>
                          </>
                        )}

                        {/* Chấm chỉ mục bên dưới */}
                        {banners.length > 1 && (
                          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/35 backdrop-blur-xs">
                            {banners.map((banner, idx) => (
                              <button
                                key={banner.MaBanner}
                                type="button"
                                aria-label={`Chuyển đến banner ${idx + 1}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCurrentSlide(idx);
                                }}
                                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                                  currentSlide === idx
                                    ? 'w-6 bg-white'
                                    : 'w-2 bg-white/55 hover:bg-white/80'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* 2 Side Sub-Banners */}
                  {!loadingBanners && (
                    <div className="col-span-12 grid grid-cols-1 md:grid-cols-2 gap-unit-md">
                      {/* Sub Banner 1 */}
                      <div
                        onClick={() => navigate('/products?search=Galaxy%20S24')}
                        className="bg-surface-container-lowest rounded-xl p-unit-md shadow-md flex flex-col justify-between hover:-translate-y-1 transition-transform cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-unit-2xs">
                            <span className="px-unit-xs py-unit-2xs bg-primary-fixed text-primary rounded font-label-spec text-label-spec uppercase">
                              Galaxy AI
                            </span>
                            <span className="font-body-sm text-body-sm text-tertiary font-bold">
                              Giảm 5.000.000đ
                            </span>
                          </div>
                          <h2 className="font-headline-sm text-headline-sm text-on-surface mb-unit-2xs">
                            Galaxy S24 Ultra
                          </h2>
                          <p className="font-body-sm text-body-sm text-on-surface-variant">
                            Quyền năng trí tuệ nhân tạo thế hệ mới, khung viền Titanium chống trầy.
                          </p>
                        </div>
                        <div className="pt-unit-sm flex items-center justify-between">
                          <span className="font-price-regular text-price-regular text-primary font-bold">
                            25.990.000đ
                          </span>
                          <span className="px-unit-sm py-unit-2xs bg-surface-container-low text-primary rounded-lg font-body-md text-body-md hover:bg-primary hover:text-on-primary transition-colors font-medium">
                            Chi tiết
                          </span>
                        </div>
                      </div>

                      {/* Sub Banner 2 */}
                      <div
                        onClick={() => navigate('/products?search=Xiaomi')}
                        className="bg-surface-container-lowest rounded-xl p-unit-md shadow-md flex flex-col justify-between hover:-translate-y-1 transition-transform cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-unit-2xs">
                            <span className="px-unit-xs py-unit-2xs bg-secondary-fixed text-secondary rounded font-label-spec text-label-spec uppercase">
                              Leica Optics
                            </span>
                            <span className="font-body-sm text-body-sm text-tertiary font-bold">
                              Sạc 120W Tặng Kèm
                            </span>
                          </div>
                          <h2 className="font-headline-sm text-headline-sm text-on-surface mb-unit-2xs">
                            Xiaomi 14T Series
                          </h2>
                          <p className="font-body-sm text-body-sm text-on-surface-variant">
                            Nhiếp ảnh bậc thầy ống kính Summilux Leica, màn hình 144Hz AI chân thực.
                          </p>
                        </div>
                        <div className="pt-unit-sm flex items-center justify-between">
                          <span className="font-price-regular text-price-regular text-primary font-bold">
                            12.490.000đ
                          </span>
                          <span className="px-unit-sm py-unit-2xs bg-surface-container-low text-primary rounded-lg font-body-md text-body-md hover:bg-primary hover:text-on-primary transition-colors font-medium">
                            Chi tiết
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              );
            })()}

            {/* 2. Khối cam kết dịch vụ / Ưu đãi độc quyền */}
            <section
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-unit-md pb-unit-2xl ${
                !loadingBanners && banners.length === 0 ? 'pt-unit-md' : ''
              }`}
            >
              <div className="p-unit-md bg-surface-container-lowest rounded-xl shadow-sm flex items-center gap-unit-sm">
                <div className="w-12 h-12 rounded-xl bg-primary-fixed flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined text-2xl">verified_user</span>
                </div>
                <div>
                  <h3 className="font-title-card text-title-card text-on-surface font-semibold">100% Chính Hãng</h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">Bảo hành 12 - 24 tháng chính ngạch</p>
                </div>
              </div>

              <div className="p-unit-md bg-surface-container-lowest rounded-xl shadow-sm flex items-center gap-unit-sm">
                <div className="w-12 h-12 rounded-xl bg-secondary-fixed flex items-center justify-center text-secondary shrink-0">
                  <span className="material-symbols-outlined text-2xl">rocket_launch</span>
                </div>
                <div>
                  <h3 className="font-title-card text-title-card text-on-surface font-semibold">Giao Siêu Tốc 2H</h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">Miễn phí giao hàng nội thành</p>
                </div>
              </div>

              <div className="p-unit-md bg-surface-container-lowest rounded-xl shadow-sm flex items-center gap-unit-sm">
                <div className="w-12 h-12 rounded-xl bg-surface-container-high flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined text-2xl">published_with_changes</span>
                </div>
                <div>
                  <h3 className="font-title-card text-title-card text-on-surface font-semibold">30 Ngày 1 Đổi 1</h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">Lỗi phần cứng từ nhà sản xuất</p>
                </div>
              </div>

              <div className="p-unit-md bg-surface-container-lowest rounded-xl shadow-sm flex items-center gap-unit-sm">
                <div className="w-12 h-12 rounded-xl bg-tertiary-fixed flex items-center justify-center text-tertiary shrink-0">
                  <span className="material-symbols-outlined text-2xl">credit_card_clock</span>
                </div>
                <div>
                  <h3 className="font-title-card text-title-card text-on-surface font-semibold">Trả Góp 0% Lãi Suất</h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">Duyệt nhanh hồ sơ online trong 5 phút</p>
                </div>
              </div>
            </section>

            {/* 3. Khối Điện Thoại Nổi Bật (Thay cho khối Điện thoại mới ra mắt & Bán chạy) */}
            <section className="mb-unit-3xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-unit-md mb-unit-lg">
                <div>
                  <span className="font-label-spec text-label-spec text-primary font-bold uppercase tracking-wider">
                    TUYỂN CHỌN HÀNG ĐẦU
                  </span>
                  <h2 className="font-headline-lg text-headline-lg text-on-surface">
                    Điện Thoại Nổi Bật
                  </h2>
                </div>

                {/* Filter Tabs */}
                <div className="flex items-center gap-unit-2xs overflow-x-auto py-unit-2xs">
                  <button
                    type="button"
                    onClick={() => navigate('/products')}
                    className="px-unit-md py-unit-xs rounded-full bg-primary text-on-primary font-body-md text-body-md font-semibold whitespace-nowrap shadow-sm hover:bg-primary-container transition-colors"
                  >
                    Tất cả
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.MaLoaiSanPham}
                      type="button"
                      onClick={() => navigate(`/products?category=${cat.MaLoaiSanPham}`)}
                      className="px-unit-md py-unit-xs rounded-full bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container hover:text-primary font-body-md text-body-md whitespace-nowrap transition-colors"
                    >
                      {cat.TenLoaiSanPham}
                    </button>
                  ))}

                </div>
              </div>

              {/* Lưới sản phẩm */}
              {loadingProducts ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-unit-md">
                  {[...Array(8)].map((_, i) => (
                    <div
                      key={i}
                      className="bg-surface-container-lowest rounded-xl p-unit-md shadow-sm space-y-3 animate-pulse"
                    >
                      <div className="w-full h-48 bg-surface-container-low rounded-lg" />
                      <div className="h-5 bg-surface-container-low rounded w-3/4" />
                      <div className="h-6 bg-surface-container-low rounded w-1/2" />
                      <div className="grid grid-cols-2 gap-unit-xs pt-2">
                        <div className="h-8 bg-surface-container-low rounded" />
                        <div className="h-8 bg-surface-container-low rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : products.length === 0 ? (
                <div className="py-16 text-center text-outline">
                  <span className="material-symbols-outlined text-5xl mb-2 text-outline">devices_off</span>
                  <p className="font-body-md text-body-md">Chưa có sản phẩm nào để hiển thị</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-unit-md">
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

              <div className="mt-unit-xl flex justify-center">
                <button
                  type="button"
                  onClick={() => navigate('/products')}
                  className="px-unit-xl py-unit-sm bg-surface-container-high text-primary font-title-card text-title-card rounded-xl hover:bg-primary hover:text-on-primary transition-colors flex items-center gap-unit-xs shadow-sm"
                >
                  <span>Xem Thêm Điện Thoại Khác</span>
                  <span className="material-symbols-outlined text-sm">expand_more</span>
                </button>
              </div>
            </section>

            {/* 4. Khối Đối Tác Chiến Lược (Thương hiệu) */}
            <section className="mb-unit-3xl bg-surface-container-lowest rounded-xl p-unit-lg shadow-sm">
              <div className="flex flex-col items-center text-center mb-unit-lg">
                <span className="font-label-spec text-label-spec text-primary font-bold uppercase tracking-wider mb-unit-2xs">
                  ĐỐI TÁC CHIẾN LƯỢC
                </span>
                <h3 className="font-headline-sm text-headline-sm text-on-surface">
                  Đại Lý Ủy Quyền Chính Thức Tại Việt Nam
                </h3>
                <p className="font-body-md text-body-md text-on-surface-variant max-w-2xl">
                  Mọi thiết bị bán ra tại SmartZone đều có hóa đơn VAT điện tử, đầy đủ tem niêm phong và bảo hành điện tử chính hãng từ hãng sản xuất.
                </p>
              </div>

              {loadingManufacturers ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-unit-sm items-center">
                  {[...Array(7)].map((_, i) => (
                    <div key={i} className="p-unit-sm bg-surface-container-low rounded-xl h-20 animate-pulse" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-unit-sm items-center">
                  {manufacturers.map((brand, idx) => {
                    const brandIcons = [
                      'laptop_mac',
                      'smartphone',
                      'devices',
                      'phone_android',
                      'cell_wifi',
                      'bolt',
                      'sports_esports',
                    ];
                    const iconName = brandIcons[idx % brandIcons.length];
                    return (
                      <div
                        key={brand.MaNhaSanXuat}
                        onClick={() => navigate(`/products?manufacturer=${brand.MaNhaSanXuat}`)}
                        className="p-unit-sm bg-surface-container-low rounded-xl flex flex-col items-center justify-center gap-unit-2xs text-center hover:bg-surface-container-high transition-colors cursor-pointer group min-h-[80px]"
                      >
                        <span className="material-symbols-outlined text-3xl text-primary group-hover:scale-110 transition-transform">
                          {iconName}
                        </span>
                        <span className="font-body-sm text-body-sm font-bold text-on-surface group-hover:text-primary transition-colors">
                          {brand.TenNhaSanXuat}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 5. Khối Tin Tức & Đánh Giá Công Nghệ (SMARTZONE BLOG) */}
            <section className="mb-unit-xl">
              <div className="flex items-center justify-between mb-unit-lg">
                <div>
                  <span className="font-label-spec text-label-spec text-primary font-bold uppercase tracking-wider">
                    SMARTZONE BLOG
                  </span>
                  <h2 className="font-headline-sm text-headline-sm text-on-surface">
                    Tin Tức &amp; Đánh Giá Công Nghệ Mới Nhất
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/products')}
                  className="font-body-md text-body-md text-primary font-semibold hover:underline flex items-center gap-unit-2xs"
                >
                  <span>Xem tất cả bài viết</span>
                  <span className="material-symbols-outlined text-sm leading-none">arrow_forward</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-unit-lg">
                {/* Post 1 */}
                <article
                  onClick={() => navigate('/products')}
                  className="bg-surface-container-lowest rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between group cursor-pointer border border-surface-container/60"
                >
                  <div>
                    <div className="w-full h-48 overflow-hidden relative">
                      <img
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        alt="Đánh giá chi tiết nút Camera Control trên iPhone 16 Pro"
                        src="https://lh3.googleusercontent.com/aida-public/AB6AXuDF5PuI_MKuVe1Yb9W5GZ6D3hVzzmujhVESqDytJlq-YQFbj64kkMB93lVa4FvBzj_y7jREDiAB1xFmyCz7Sl9N1pywAcmjL3ZMkVVzwmfchdKoIFKChd6NlMEK4aRtss50BjN7PcRVMpmxfEfWXSZm3I8nw7QOxTkcw4BotIB8FJJbMriTLev9vavklvy_-fWkJhER8D-q727ONJsBWtYuvB7qNfdpks0c8bhudT1erDGMXPefzFL8"
                      />
                      <span className="absolute top-unit-xs left-unit-xs px-unit-xs py-unit-2xs bg-surface-container-lowest/90 backdrop-blur rounded text-primary font-label-spec text-label-spec uppercase font-bold shadow-sm">
                        Đánh giá
                      </span>
                    </div>
                    <div className="p-unit-md">
                      <div className="flex items-center gap-unit-xs font-body-sm text-body-sm text-outline mb-unit-xs">
                        <span>24/10/2025</span>
                        <span>•</span>
                        <span>5 phút đọc</span>
                      </div>
                      <h3 className="font-title-card text-title-card text-on-surface mb-unit-xs group-hover:text-primary transition-colors leading-snug">
                        Đánh giá chi tiết nút Camera Control trên iPhone 16 Pro: Cuộc cách mạng chụp ảnh di động?
                      </h3>
                      <p className="font-body-md text-body-md text-on-surface-variant line-clamp-2">
                        Trải nghiệm thực tế phím bấm điện dung mới của Apple sau 2 tuần: Nhanh hơn, chính xác hơn và mở ra cách quay phim hoàn toàn mới.
                      </p>
                    </div>
                  </div>
                  <div className="px-unit-md pb-unit-md">
                    <span className="font-body-md text-body-md text-primary font-semibold hover:underline flex items-center gap-unit-2xs">
                      <span>Đọc tiếp</span>
                      <span className="material-symbols-outlined text-xs leading-none">arrow_forward</span>
                    </span>
                  </div>
                </article>

                {/* Post 2 */}
                <article
                  onClick={() => navigate('/products')}
                  className="bg-surface-container-lowest rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between group cursor-pointer border border-surface-container/60"
                >
                  <div>
                    <div className="w-full h-48 overflow-hidden relative">
                      <img
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        alt="Top 5 tính năng Galaxy AI hữu ích nhất cho người đi làm"
                        src="https://lh3.googleusercontent.com/aida-public/AB6AXuBBhogMxY9PMDq8PKbHOpyQAB1nbX3wD8nEwHRiWTfWCYMskCRwub-i7Ce-ZgxByBFQgu-YkCtoeUrCUqhVjh2-YqRJf4rZTeM0Dcd1IrHPmk3eHwGIuSy3Zn6JI_tH39Exq7OcKlhzcGR9mGHqFw3kzmwC3Lreemknb4IkgMHd-kJgA517VhZLTt_mE8JaTli6dUoXYanG-9LNf96JIduP4WVSBJfUxWlsa4p46zUv2B35kPHFogB-"
                      />
                      <span className="absolute top-unit-xs left-unit-xs px-unit-xs py-unit-2xs bg-surface-container-lowest/90 backdrop-blur rounded text-secondary font-label-spec text-label-spec uppercase font-bold shadow-sm">
                        Mẹo &amp; Thủ thuật
                      </span>
                    </div>
                    <div className="p-unit-md">
                      <div className="flex items-center gap-unit-xs font-body-sm text-body-sm text-outline mb-unit-xs">
                        <span>22/10/2025</span>
                        <span>•</span>
                        <span>4 phút đọc</span>
                      </div>
                      <h3 className="font-title-card text-title-card text-on-surface mb-unit-xs group-hover:text-primary transition-colors leading-snug">
                        Top 5 tính năng Galaxy AI hữu ích nhất cho người đi làm bạn không nên bỏ lỡ
                      </h3>
                      <p className="font-body-md text-body-md text-on-surface-variant line-clamp-2">
                        Khoanh tròn tìm kiếm, tóm tắt ghi chú cuộc họp tức thì và dịch cuộc gọi song phương trực tiếp không cần mạng Internet.
                      </p>
                    </div>
                  </div>
                  <div className="px-unit-md pb-unit-md">
                    <span className="font-body-md text-body-md text-primary font-semibold hover:underline flex items-center gap-unit-2xs">
                      <span>Đọc tiếp</span>
                      <span className="material-symbols-outlined text-xs leading-none">arrow_forward</span>
                    </span>
                  </div>
                </article>

                {/* Post 3 */}
                <article
                  onClick={() => navigate('/products')}
                  className="bg-surface-container-lowest rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between group cursor-pointer border border-surface-container/60"
                >
                  <div>
                    <div className="w-full h-48 overflow-hidden relative">
                      <img
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        alt="So sánh chất ảnh Leica trên Xiaomi 14T Series và hệ thống xử lý màu trên iPhone 15"
                        src="https://lh3.googleusercontent.com/aida-public/AB6AXuBi2SScxqW3aL9Mgq9wHdEhHt0fDTNIL05KDVBB7bELLwUFXHqcYVbJ_-VQgdMsUigXNbz6-liCcILv06nKrQ1GA4S43a3E6LpFiV5qmM_LMQMztbgSCqBHclJ4Z58mw1Mj4K8iZMAnIQN7RtV5vGLwNk32SBG2KA5CSkX_lx1Q9KSSf0YZmt4QNQPdWa2049GAFuWnIbg3igqYX32ZOx6zmfyyUkeSg9yWmzXaC9HeWa2g-aKBcoFk"
                      />
                      <span className="absolute top-unit-xs left-unit-xs px-unit-xs py-unit-2xs bg-surface-container-lowest/90 backdrop-blur rounded text-tertiary-container font-label-spec text-label-spec uppercase font-bold shadow-sm">
                        So sánh
                      </span>
                    </div>
                    <div className="p-unit-md">
                      <div className="flex items-center gap-unit-xs font-body-sm text-body-sm text-outline mb-unit-xs">
                        <span>19/10/2025</span>
                        <span>•</span>
                        <span>6 phút đọc</span>
                      </div>
                      <h3 className="font-title-card text-title-card text-on-surface mb-unit-xs group-hover:text-primary transition-colors leading-snug">
                        So sánh chất ảnh Leica trên Xiaomi 14T Series và hệ thống xử lý màu trên iPhone 15
                      </h3>
                      <p className="font-body-md text-body-md text-on-surface-variant line-clamp-2">
                        Khi Leica Authentic đối đầu với Smart HDR 5 của Apple: Điểm khác biệt rõ rệt trong nhiếp ảnh chân dung và tương phản ánh sáng.
                      </p>
                    </div>
                  </div>
                  <div className="px-unit-md pb-unit-md">
                    <span className="font-body-md text-body-md text-primary font-semibold hover:underline flex items-center gap-unit-2xs">
                      <span>Đọc tiếp</span>
                      <span className="material-symbols-outlined text-xs leading-none">arrow_forward</span>
                    </span>
                  </div>
                </article>
              </div>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default HomePage;
