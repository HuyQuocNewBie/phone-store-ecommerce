import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ArrowRight, Sparkles, ShieldCheck } from 'lucide-react';

const DEFAULT_SUB_PROMOS = [
  {
    id: 'default-promo-1',
    badge: 'ƯU ĐÃI ĐỘC QUYỀN',
    title: 'Thu Cũ Đổi Mới — Trợ Giá 2 Triệu',
    subtitle: 'Lên đời flagship nhanh gọn, định giá minh bạch tại SmartZone',
    cta: 'Khám phá ngay',
    link: '/products',
    gradient: 'from-primary via-primary-container to-blue-700',
    Icon: Sparkles,
  },
  {
    id: 'default-promo-2',
    badge: 'TRẢ GÓP 0%',
    title: 'Trả Góp 0% — Giao Siêu Tốc 2H',
    subtitle: 'Duyệt hồ sơ online 5 phút, bảo hành chính hãng 12 - 24 tháng',
    cta: 'Mua sắm ngay',
    link: '/products',
    gradient: 'from-slate-900 via-slate-800 to-secondary',
    Icon: ShieldCheck,
  },
];

const isBannerActive = (banner) => {
  if (!banner) return false;
  return banner.TrangThai === undefined || Number(banner.TrangThai) === 1;
};

const getBannerType = (banner) => {
  return String(banner?.LoaiBanner || '').trim().toLowerCase() === 'phu' ? 'Phu' : 'Chinh';
};

/**
 * Khu vực Hero Banner 2 cột chuẩn thương mại điện tử:
 * - Cột trái (8/12): Carousel Slider Banner chính (LoaiBanner === 'Chinh')
 * - Cột phải (4/12): 2 Banner phụ xếp dọc (LoaiBanner === 'Phu', tối đa 2) hoặc thẻ promo mặc định SmartZone
 */
const HeroBanner = ({ banners = [], loading = false }) => {
  const navigate = useNavigate();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const { mainBanners, subBanners } = useMemo(() => {
    const list = Array.isArray(banners) ? banners.filter(isBannerActive) : [];
    const sorted = [...list].sort(
      (a, b) => Number(a.ThuTuHienThi ?? 0) - Number(b.ThuTuHienThi ?? 0)
    );

    const main = sorted.filter((b) => getBannerType(b) === 'Chinh');
    const sub = sorted.filter((b) => getBannerType(b) === 'Phu').slice(0, 2);

    return { mainBanners: main, subBanners: sub };
  }, [banners]);

  useEffect(() => {
    setCurrentSlide(0);
  }, [mainBanners.length]);

  useEffect(() => {
    if (mainBanners.length <= 1 || isPaused) return undefined;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % mainBanners.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [mainBanners.length, isPaused]);

  const handlePrevSlide = useCallback(
    (e) => {
      e.stopPropagation();
      if (mainBanners.length <= 1) return;
      setCurrentSlide((prev) => (prev === 0 ? mainBanners.length - 1 : prev - 1));
    },
    [mainBanners.length]
  );

  const handleNextSlide = useCallback(
    (e) => {
      e.stopPropagation();
      if (mainBanners.length <= 1) return;
      setCurrentSlide((prev) => (prev + 1) % mainBanners.length);
    },
    [mainBanners.length]
  );

  const handleNavigateTarget = useCallback(
    (rawTarget) => {
      const target = rawTarget ? String(rawTarget).trim() : '';
      if (!target) return;
      if (target.startsWith('http://') || target.startsWith('https://')) {
        window.open(target, '_blank', 'noopener,noreferrer');
        return;
      }
      navigate(target.startsWith('/') ? target : `/${target}`);
    },
    [navigate]
  );

  if (!loading && mainBanners.length === 0 && subBanners.length === 0) {
    return null;
  }

  if (loading) {
    return (
      <section className="pt-unit-md pb-unit-xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 h-[320px] md:h-[360px] rounded-2xl bg-surface-container animate-pulse flex items-center justify-center">
            <span className="text-sm font-medium text-on-surface-variant">
              Đang tải banner...
            </span>
          </div>
          <div className="lg:col-span-4 flex flex-col gap-4 h-[320px] md:h-[360px]">
            <div className="flex-1 h-1/2 rounded-2xl bg-surface-container animate-pulse" />
            <div className="flex-1 h-1/2 rounded-2xl bg-surface-container animate-pulse" />
          </div>
        </div>
      </section>
    );
  }

  const activeIndex = mainBanners.length > 0 ? currentSlide % mainBanners.length : 0;

  return (
    <section className="pt-unit-md pb-unit-xl">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Cột trái (~67%): Carousel Slider Banner chính */}
        <div className="lg:col-span-8">
          <div
            className="relative w-full h-[320px] md:h-[360px] rounded-2xl overflow-hidden shadow-md bg-slate-900/5 group"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
          >
            {mainBanners.length > 0 ? (
              <>
                <div
                  className="flex w-full h-full transition-transform duration-500 ease-out"
                  style={{ transform: `translateX(-${activeIndex * 100}%)` }}
                >
                  {mainBanners.map((banner) => {
                    const hasLink = Boolean(
                      banner.LienKetDich && String(banner.LienKetDich).trim()
                    );
                    return (
                      <div
                        key={banner.MaBanner}
                        onClick={() => handleNavigateTarget(banner.LienKetDich)}
                        role={hasLink ? 'button' : undefined}
                        tabIndex={hasLink ? 0 : undefined}
                        onKeyDown={(e) => {
                          if (hasLink && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            handleNavigateTarget(banner.LienKetDich);
                          }
                        }}
                        className={`w-full min-w-full h-full shrink-0 relative select-none overflow-hidden rounded-2xl ${
                          hasLink ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        <img
                          src={banner.HinhAnh}
                          alt={banner.TieuDe || 'Banner chính SmartZone'}
                          className="w-full h-full object-cover rounded-2xl"
                        />
                      </div>
                    );
                  })}
                </div>

                {mainBanners.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Banner trước"
                      onClick={handlePrevSlide}
                      className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-900/50 hover:bg-slate-900/80 text-white backdrop-blur-sm flex items-center justify-center transition-all cursor-pointer shadow-md"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Banner tiếp theo"
                      onClick={handleNextSlide}
                      className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-900/50 hover:bg-slate-900/80 text-white backdrop-blur-sm flex items-center justify-center transition-all cursor-pointer shadow-md"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>

                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/35 backdrop-blur-sm">
                      {mainBanners.map((banner, idx) => (
                        <button
                          key={banner.MaBanner}
                          type="button"
                          aria-label={`Chuyển đến banner ${idx + 1}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setCurrentSlide(idx);
                          }}
                          className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                            activeIndex === idx
                              ? 'w-6 bg-white'
                              : 'w-2 bg-white/55 hover:bg-white/80'
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </>
            ) : (
              /* Fallback khi chỉ có banner phụ mà chưa bật banner chính */
              <div
                role="button"
                tabIndex={0}
                onClick={() => navigate('/products')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate('/products');
                  }
                }}
                className="w-full h-full rounded-2xl bg-gradient-to-br from-slate-900 via-primary-container to-primary text-white p-6 sm:p-10 flex flex-col justify-between cursor-pointer relative overflow-hidden"
              >
                <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/10 blur-xl pointer-events-none" />
                <div className="space-y-3 max-w-lg relative z-10">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5" />
                    SmartZone Flagship Store
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                    Công Nghệ Đỉnh Cao — Chính Hãng 100%
                  </h2>
                  <p className="text-sm sm:text-base text-white/85">
                    Khám phá smartphone thế hệ mới với ưu đãi trả góp 0% và giao siêu tốc 2H.
                  </p>
                </div>
                <div className="relative z-10">
                  <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-primary font-bold text-sm shadow-sm hover:bg-slate-100 transition-colors">
                    Mua sắm ngay
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Cột phải (~33%): 2 Banner phụ xếp dọc hoặc thẻ promo mặc định SmartZone */}
        <div className="lg:col-span-4 flex flex-col gap-4 h-[320px] md:h-[360px]">
          {[0, 1].map((slotIndex) => {
            const subBanner = subBanners[slotIndex];

            if (subBanner) {
              const hasLink = Boolean(
                subBanner.LienKetDich && String(subBanner.LienKetDich).trim()
              );
              return (
                <div
                  key={subBanner.MaBanner}
                  onClick={() => handleNavigateTarget(subBanner.LienKetDich)}
                  role={hasLink ? 'button' : undefined}
                  tabIndex={hasLink ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (hasLink && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handleNavigateTarget(subBanner.LienKetDich);
                    }
                  }}
                  className={`relative flex-1 min-h-0 h-1/2 w-full rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 group select-none bg-slate-900/5 ${
                    hasLink ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <img
                    src={subBanner.HinhAnh}
                    alt={subBanner.TieuDe || `Banner phụ ${slotIndex + 1}`}
                    className="w-full h-full object-cover rounded-2xl group-hover:scale-[1.02] transition-transform duration-500"
                  />
                </div>
              );
            }

            const promo = DEFAULT_SUB_PROMOS[slotIndex];
            const PromoIcon = promo.Icon;

            return (
              <div
                key={promo.id}
                role="button"
                tabIndex={0}
                onClick={() => handleNavigateTarget(promo.link)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleNavigateTarget(promo.link);
                  }
                }}
                className={`relative flex-1 min-h-0 h-1/2 w-full rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 group cursor-pointer bg-gradient-to-br ${promo.gradient} text-white p-4 sm:p-5 flex flex-col justify-between select-none`}
              >
                <div className="absolute -right-6 -bottom-6 w-28 h-28 rounded-full bg-white/10 group-hover:scale-110 transition-transform duration-500 pointer-events-none" />
                <div className="relative z-10 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-sm text-[10px] font-bold uppercase tracking-wider">
                      <PromoIcon className="w-3 h-3" />
                      {promo.badge}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold leading-snug line-clamp-1 pt-0.5">
                    {promo.title}
                  </h3>
                  <p className="text-xs text-white/80 line-clamp-1">
                    {promo.subtitle}
                  </p>
                </div>
                <div className="relative z-10 flex items-center gap-1.5 text-xs font-bold text-white/95 group-hover:translate-x-1 transition-transform">
                  <span>{promo.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default HeroBanner;
