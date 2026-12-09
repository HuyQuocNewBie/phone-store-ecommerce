import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Pause,
  Play,
} from 'lucide-react';

const DEFAULT_SUB_PROMOS = [
  {
    id: 'default-promo-1',
    tag: 'Thu cũ đổi mới',
    title: 'Lên đời flagship nhanh gọn, định giá minh bạch',
    subtitle: 'Trợ giá hấp dẫn trực tiếp khi nâng cấp thiết bị tại SmartZone',
    cta: 'Khám phá ngay',
    link: '/products',
    surfaceClass: 'bg-brand-800 border-brand-700 text-white',
    badgeClass: 'bg-white/15 text-white',
    subtitleClass: 'text-brand-100',
    Icon: Sparkles,
  },
  {
    id: 'default-promo-2',
    tag: 'Trả góp 0%',
    title: 'Trả góp linh hoạt — Giao hàng nhanh',
    subtitle: 'Thanh toán minh bạch qua COD, VNPay, ZaloPay cùng bảo hành chính hãng',
    cta: 'Mua sắm ngay',
    link: '/products',
    surfaceClass: 'bg-ink border-slate-800 text-white',
    badgeClass: 'bg-accent-600 text-white',
    subtitleClass: 'text-slate-300',
    Icon: ShieldCheck,
  },
];

const DEFAULT_BANNER_RATIO = 2.1;
const clampBannerRatio = (ratio, min = 1.55, max = 3.25) =>
  Math.min(max, Math.max(min, ratio));

const isBannerActive = (banner) => {
  if (!banner) return false;
  return banner.TrangThai === undefined || Number(banner.TrangThai) === 1;
};

const getBannerType = (banner) => {
  return String(banner?.LoaiBanner || '').trim().toLowerCase() === 'phu' ? 'Phu' : 'Chinh';
};

/**
 * Khu vực Hero Banner 2 cột chuẩn thương mại điện tử:
 * - Tự đo tỷ lệ gốc (naturalWidth / naturalHeight) của từng ảnh banner khi tải xong
 *   và cân chỉnh tỷ lệ 2 cột + chiều cao hàng để hiển thị trọn vẹn 100% ảnh banner
 *   (không zoom cắt góc, không bị khoảng trắng thừa hai bên).
 */
const HeroBanner = ({ banners = [], loading = false }) => {
  const navigate = useNavigate();
  const gridRef = useRef(null);

  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [bannerRatios, setBannerRatios] = useState({});
  const [containerWidth, setContainerWidth] = useState(1232);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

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
    }, 4500);
    return () => clearInterval(timer);
  }, [mainBanners.length, isPaused]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(min-width: 1024px)');
    const updateMatch = () => setIsDesktop(mq.matches);
    updateMatch();

    if (mq.addEventListener) {
      mq.addEventListener('change', updateMatch);
      return () => mq.removeEventListener('change', updateMatch);
    }
    mq.addListener(updateMatch);
    return () => mq.removeListener(updateMatch);
  }, []);

  useEffect(() => {
    const node = gridRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;

    const updateWidth = () => {
      if (node.clientWidth > 0) {
        setContainerWidth(node.clientWidth);
      }
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(node);
    return () => observer.disconnect();
  }, [loading, mainBanners.length, subBanners.length]);

  const handleBannerImageLoad = useCallback((bannerId, e) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (!naturalWidth || !naturalHeight) return;
    const ratio = clampBannerRatio(naturalWidth / naturalHeight);
    setBannerRatios((prev) => {
      if (prev[bannerId] && Math.abs(prev[bannerId] - ratio) < 0.01) {
        return prev;
      }
      return { ...prev, [bannerId]: ratio };
    });
  }, []);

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

  const activeIndex = mainBanners.length > 0 ? currentSlide % mainBanners.length : 0;
  const activeMainBanner = mainBanners[activeIndex];
  const mainRatio =
    (activeMainBanner && bannerRatios[activeMainBanner.MaBanner]) || DEFAULT_BANNER_RATIO;

  const subRatio0 =
    (subBanners[0] && bannerRatios[subBanners[0].MaBanner]) || mainRatio || DEFAULT_BANNER_RATIO;
  const subRatio1 =
    (subBanners[1] && bannerRatios[subBanners[1].MaBanner]) || subRatio0 || DEFAULT_BANNER_RATIO;

  // Tính tỷ lệ chia cột trên Desktop sao cho:
  // W_L / mainRatio === W_R * (1/subRatio0 + 1/subRatio1) + gap
  // Đồng thời mỗi ô đều áp dụng aspectRatio riêng nên cả Banner chính lẫn 2 Banner phụ đều khít 100% ảnh & thẳng mép dưới
  const desktopGridMetrics = useMemo(() => {
    const gap = 16;
    const totalColsWidth = Math.max(containerWidth - gap, 600);
    const invMain = 1 / mainRatio;
    const invSubSum = 1 / subRatio0 + 1 / subRatio1;
    const rawLeftWidth = (totalColsWidth * invSubSum + gap) / (invMain + invSubSum);
    const leftFraction = Math.min(0.75, Math.max(0.56, rawLeftWidth / totalColsWidth));
    const rightFraction = 1 - leftFraction;

    return {
      gridTemplateColumns: `minmax(0, ${leftFraction.toFixed(4)}fr) minmax(0, ${rightFraction.toFixed(4)}fr)`,
    };
  }, [containerWidth, mainRatio, subRatio0, subRatio1]);

  if (!loading && mainBanners.length === 0 && subBanners.length === 0) {
    return null;
  }

  if (loading) {
    return (
      <section className="pt-5 pb-6">
        <div
          ref={gridRef}
          className="grid grid-cols-1 gap-4 items-stretch"
          style={isDesktop ? { gridTemplateColumns: desktopGridMetrics.gridTemplateColumns } : undefined}
        >
          <div
            style={{ aspectRatio: String(DEFAULT_BANNER_RATIO) }}
            className="min-w-0 w-full rounded-2xl bg-surface-card ring-1 ring-line animate-pulse flex items-center justify-center"
          >
            <span className="text-xs font-medium text-ink-subtle">Đang tải banner...</span>
          </div>
          <div className="min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-col lg:justify-between gap-4">
            <div
              style={{ aspectRatio: String(DEFAULT_BANNER_RATIO) }}
              className="w-full rounded-2xl bg-surface-card ring-1 ring-line animate-pulse"
            />
            <div
              style={{ aspectRatio: String(DEFAULT_BANNER_RATIO) }}
              className="w-full rounded-2xl bg-surface-card ring-1 ring-line animate-pulse"
            />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="pt-5 pb-6" aria-label="Banner nổi bật SmartZone">
      <div
        ref={gridRef}
        className="grid grid-cols-1 gap-4 items-stretch"
        style={isDesktop ? { gridTemplateColumns: desktopGridMetrics.gridTemplateColumns } : undefined}
      >
        {/* Cột trái: Carousel Slider Banner chính — khớp đúng tỷ lệ gốc ảnh, không cắt góc, không thừa viền */}
        <div className="min-w-0">
          <div
            style={mainBanners.length > 0 ? { aspectRatio: String(mainRatio) } : undefined}
            className={`relative w-full rounded-2xl overflow-hidden ring-1 ring-line bg-surface-card group transition-[aspect-ratio] duration-300 ease-smooth ${
              mainBanners.length === 0 ? 'min-h-[240px] lg:h-[360px]' : ''
            }`}
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onFocus={() => setIsPaused(true)}
            onBlur={() => setIsPaused(false)}
          >
            {mainBanners.length > 0 ? (
              <>
                <div
                  className="flex w-full h-full transition-transform duration-500 ease-smooth"
                  style={{ transform: `translateX(-${activeIndex * 100}%)` }}
                >
                  {mainBanners.map((banner, idx) => {
                    const hasLink = Boolean(
                      banner.LienKetDich && String(banner.LienKetDich).trim()
                    );
                    return (
                      <div
                        key={banner.MaBanner}
                        onClick={() => handleNavigateTarget(banner.LienKetDich)}
                        role={hasLink ? 'button' : undefined}
                        tabIndex={hasLink && idx === activeIndex ? 0 : undefined}
                        onKeyDown={(e) => {
                          if (hasLink && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            handleNavigateTarget(banner.LienKetDich);
                          }
                        }}
                        className={`w-full min-w-full h-full shrink-0 relative select-none overflow-hidden flex items-center justify-center bg-surface-card ${
                          hasLink ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        <img
                          src={banner.HinhAnh}
                          alt={banner.TieuDe || 'Banner chính SmartZone'}
                          onLoad={(e) => handleBannerImageLoad(banner.MaBanner, e)}
                          className="w-full h-full object-contain block"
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
                      className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-ink/55 hover:bg-ink/85 text-white flex items-center justify-center transition-all duration-300 ease-smooth cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Banner tiếp theo"
                      onClick={handleNextSlide}
                      className="absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-ink/55 hover:bg-ink/85 text-white flex items-center justify-center transition-all duration-300 ease-smooth cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" aria-hidden="true" />
                    </button>

                    {/* Slide Indicators + Pause Control */}
                    <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1 rounded-full bg-ink/60">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsPaused((prev) => !prev);
                        }}
                        aria-label={isPaused ? 'Tiếp tục chuyển slide' : 'Tạm dừng chuyển slide'}
                        className="text-white/85 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
                      >
                        {isPaused ? (
                          <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                        ) : (
                          <Pause className="w-3 h-3 fill-current" aria-hidden="true" />
                        )}
                      </button>
                      <span className="w-px h-3 bg-white/25" aria-hidden="true" />
                      <div className="flex items-center gap-1.5">
                        {mainBanners.map((banner, idx) => (
                          <button
                            key={banner.MaBanner}
                            type="button"
                            aria-label={`Chuyển đến banner ${idx + 1}`}
                            aria-current={activeIndex === idx ? 'true' : undefined}
                            onClick={(e) => {
                              e.stopPropagation();
                              setCurrentSlide(idx);
                            }}
                            className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                              activeIndex === idx
                                ? 'w-6 bg-white'
                                : 'w-2 bg-white/45 hover:bg-white/80'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[10px] font-semibold text-white/80 tabular-nums pl-1">
                        {activeIndex + 1}/{mainBanners.length}
                      </span>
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
                className="w-full h-full bg-brand-800 text-white p-6 sm:p-10 flex flex-col justify-between cursor-pointer relative overflow-hidden"
              >
                <div className="space-y-3 max-w-lg relative z-10">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>SmartZone Flagship Store</span>
                  </span>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight">
                    Công nghệ chính hãng, chọn đúng thiết bị ngay hôm nay
                  </h2>
                  <p className="text-sm sm:text-base text-brand-100 leading-relaxed">
                    So sánh thông số trực quan, áp dụng đa voucher và thanh toán linh hoạt.
                  </p>
                </div>
                <div className="relative z-10">
                  <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-brand-800 font-semibold text-sm hover:bg-brand-50 transition-colors">
                    <span>Mua sắm ngay</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Cột phải: 2 Banner phụ xếp dọc — mỗi banner tự khớp đúng tỷ lệ gốc, thẳng hàng trên & dưới với Banner chính */}
        <div className="min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-col lg:justify-between gap-4">
          {[0, 1].map((slotIndex) => {
            const subBanner = subBanners[slotIndex];
            const slotRatio = slotIndex === 0 ? subRatio0 : subRatio1;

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
                  style={{ aspectRatio: String(slotRatio) }}
                  className={`relative w-full rounded-2xl overflow-hidden ring-1 ring-line hover:ring-brand-300 hover:shadow-card transition-all duration-300 ease-smooth group select-none bg-surface-card flex items-center justify-center ${
                    hasLink ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <img
                    src={subBanner.HinhAnh}
                    alt={subBanner.TieuDe || `Banner phụ ${slotIndex + 1}`}
                    onLoad={(e) => handleBannerImageLoad(subBanner.MaBanner, e)}
                    className="w-full h-full object-contain block"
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
                style={!isDesktop ? { aspectRatio: String(DEFAULT_BANNER_RATIO) } : undefined}
                className={`relative min-h-[140px] lg:min-h-0 lg:flex-1 w-full rounded-2xl overflow-hidden border transition-all duration-300 ease-smooth group cursor-pointer p-5 flex flex-col justify-between select-none ${promo.surfaceClass}`}
              >
                <div className="space-y-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${promo.badgeClass}`}
                  >
                    <PromoIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{promo.tag}</span>
                  </span>
                  <h3 className="font-display text-sm sm:text-base font-bold leading-snug line-clamp-2">
                    {promo.title}
                  </h3>
                  <p className={`text-xs line-clamp-1 ${promo.subtitleClass}`}>{promo.subtitle}</p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white group-hover:translate-x-1 transition-transform">
                  <span>{promo.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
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
