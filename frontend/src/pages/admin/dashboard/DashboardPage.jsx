import { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingCart,
  DollarSign,
  BarChart3,
  AlertCircle,
  RefreshCw,
  Package,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Smartphone,
  ArrowRight,
  TrendingUp,
  Calendar,
  Award,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import api from '../../../services/api';
import { getOrderStatusDisplayLabel } from '../../../utils/orderSync';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const formatVND = (value) => {
  if (value === null || value === undefined || isNaN(value)) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
};

const formatShort = (value) => {
  if (!value && value !== 0) return '0';
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} tỷ`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return String(value);
};

const formatImageUrl = (url) => {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const base =
    import.meta.env.VITE_BACKEND_URL ||
    (import.meta.env.VITE_API_BASE_URL
      ? import.meta.env.VITE_API_BASE_URL.replace(/\/api\/v1\/?$/, '')
      : 'http://localhost:5000');
  return `${base}${cleanPath}`;
};

const ProductThumb = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="w-11 h-11 rounded-xl bg-surface-subtle flex items-center justify-center shrink-0">
        <Smartphone className="w-5 h-5 text-ink-subtle" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={formatImageUrl(src)}
      alt={alt}
      onError={() => setFailed(true)}
      className="w-11 h-11 rounded-xl object-contain bg-surface-subtle p-1 shrink-0"
    />
  );
};

// ─── Status Colors ────────────────────────────────────────────────────────────
const STATUS_MAP = {
  'Đã hoàn thành':   { color: '#059669' },
  DaGiao:            { color: '#059669' },
  'Đã giao':         { color: '#059669' },
  HoanTat:           { color: '#059669' },
  'Đang xử lý':      { color: '#2563EB' },
  DaXacNhan:         { color: '#2563EB' },
  'Đã xác nhận':     { color: '#2563EB' },
  DangDongGoi:       { color: '#1D4ED8' },
  'Đang đóng gói':   { color: '#1D4ED8' },
  ChoGiaoHang:       { color: '#0891B2' },
  'Chờ giao hàng':   { color: '#0891B2' },
  'Đang giao':       { color: '#D97706' },
  DangGiao:          { color: '#D97706' },
  'Đã hủy':          { color: '#DC2626' },
  DaHuy:             { color: '#DC2626' },
  GiaoThatBai:       { color: '#B91C1C' },
  'Giao thất bại':   { color: '#B91C1C' },
  'Chờ xác nhận':    { color: '#475569' },
  ChoXacNhan:        { color: '#475569' },
  YeuCauDoiTra:      { color: '#EA580C' },
  'Yêu cầu đổi trả': { color: '#EA580C' },
  DaHoanTien:        { color: '#0F766E' },
  'Đã hoàn tiền':    { color: '#0F766E' },
};
const FALLBACK_COLORS = ['#2563EB', '#0F766E', '#059669', '#D97706', '#DC2626', '#475569'];

const TIME_FRAMES = [
  { id: 'day', label: 'Ngày' },
  { id: 'month', label: 'Tháng' },
  { id: 'year', label: 'Năm' },
];

// ─── Skeleton & Error Components ──────────────────────────────────────────────
const SkeletonBox = ({ className = '' }) => (
  <div className={`animate-pulse bg-surface-hover rounded-xl ${className}`} />
);

const StatCardSkeleton = () => (
  <div className="bg-surface-card border border-line rounded-2xl p-5 space-y-4">
    <div className="flex items-start justify-between">
      <SkeletonBox className="w-10 h-10 rounded-xl" />
      <SkeletonBox className="w-20 h-5 rounded-full" />
    </div>
    <SkeletonBox className="h-7 w-2/3 rounded-lg" />
    <SkeletonBox className="h-3.5 w-3/4 rounded-lg" />
  </div>
);

const ErrorAlert = ({ message, onRetry }) => (
  <div className="flex items-center gap-3 px-4 py-3 bg-status-danger-bg border border-status-danger-border rounded-xl text-status-danger-text text-sm">
    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
    <span className="flex-1 font-medium">{message}</span>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="flex items-center gap-1.5 text-xs font-semibold text-status-danger-text hover:text-status-danger-strong transition-colors px-2.5 py-1 rounded-lg hover:bg-status-danger-border/35 cursor-pointer"
      >
        <RefreshCw className="w-3 h-3" aria-hidden="true" /> Thử lại
      </button>
    )}
  </div>
);

// ─── Custom Tooltips ──────────────────────────────────────────────────────────
const CustomRevenueTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  return (
    <div className="bg-surface-card border border-line rounded-xl p-3 shadow-popover text-xs space-y-1.5 min-w-[184px]">
      <p className="text-ink-muted font-semibold border-b border-line-subtle pb-1.5">
        {item?.fullLabel || item?.label}
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-ink-secondary">
          <span className="w-2 h-2 rounded-full bg-brand-600" />
          Doanh thu
        </span>
        <span className="text-ink font-bold tabular-nums">{formatVND(item?.doanhThu || 0)}</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-ink-secondary">
          <span className="w-2 h-2 rounded-full bg-status-success" />
          Đơn thành công
        </span>
        <span className="text-status-success-text font-semibold tabular-nums">
          {(item?.soDon || 0).toLocaleString('vi-VN')} đơn
        </span>
      </div>
    </div>
  );
};

const CustomPieTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0];
  const color = STATUS_MAP[d.name]?.color || FALLBACK_COLORS[0];
  return (
    <div className="bg-surface-card border border-line rounded-xl p-3 shadow-popover text-xs">
      <p className="font-semibold mb-1" style={{ color }}>
        {getOrderStatusDisplayLabel(d.name)}
      </p>
      <p className="text-ink font-bold tabular-nums">{d.value?.toLocaleString('vi-VN')} đơn</p>
    </div>
  );
};

// ─── Main Dashboard Page ──────────────────────────────────────────────────────
const DashboardPage = () => {
  const navigate = useNavigate();
  const currentYear = new Date().getFullYear();

  const [cards, setCards] = useState(null);
  const [timeFrame, setTimeFrame] = useState('month'); // 'day' | 'month' | 'year'
  const [chartStyle, setChartStyle] = useState('area'); // 'area' | 'bar'
  const [dayRange, setDayRange] = useState(14); // 7 | 14 | 30
  const [selectedYear, setSelectedYear] = useState(currentYear);

  const [revenueSeries, setRevenueSeries] = useState({
    day: [],
    month: [],
    year: [],
  });
  const [orderStatus, setOrderStatus] = useState([]);
  const [topProducts, setTopProducts] = useState([]);

  const [loadingCards, setLoadingCards] = useState(true);
  const [loadingRevenue, setLoadingRevenue] = useState(true);
  const [switchingRevenue, setSwitchingRevenue] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [loadingTopProducts, setLoadingTopProducts] = useState(true);

  const [errorCards, setErrorCards] = useState(null);
  const [errorRevenue, setErrorRevenue] = useState(null);
  const [errorStatus, setErrorStatus] = useState(null);
  const [errorTopProducts, setErrorTopProducts] = useState(null);

  // ── API Calls ───────────────────────────────────────────────────────────────
  const fetchCards = useCallback(async () => {
    setLoadingCards(true);
    setErrorCards(null);
    try {
      const res = await api.get('/admin/dashboard/cards');
      setCards(res.data.data);
    } catch (err) {
      setErrorCards(err.response?.data?.message || 'Không thể tải thẻ thống kê');
    } finally {
      setLoadingCards(false);
    }
  }, []);

  // Preload cả 3 bộ dữ liệu Ngày / Tháng / Năm để chuyển filter mượt mà tức thì
  const fetchAllRevenueCharts = useCallback(
    async ({ days = dayRange, year = selectedYear, silent = false } = {}) => {
      if (silent) {
        setSwitchingRevenue(true);
      } else {
        setLoadingRevenue(true);
      }
      setErrorRevenue(null);
      try {
        const [resDay, resMonth, resYear] = await Promise.all([
          api.get('/admin/dashboard/charts/revenue', { params: { period: 'day', days } }),
          api.get('/admin/dashboard/charts/revenue', { params: { period: 'month', year } }),
          api.get('/admin/dashboard/charts/revenue', { params: { period: 'year' } }),
        ]);

        setRevenueSeries({
          day: resDay.data?.data || [],
          month: resMonth.data?.data || [],
          year: resYear.data?.data || [],
        });
      } catch (err) {
        setErrorRevenue(err.response?.data?.message || 'Không thể tải biểu đồ doanh thu');
      } finally {
        setLoadingRevenue(false);
        setSwitchingRevenue(false);
      }
    },
    [dayRange, selectedYear]
  );

  const fetchOrderStatus = useCallback(async () => {
    setLoadingStatus(true);
    setErrorStatus(null);
    try {
      const res = await api.get('/admin/dashboard/charts/order-status');
      setOrderStatus(res.data.data || []);
    } catch (err) {
      setErrorStatus(err.response?.data?.message || 'Không thể tải biểu đồ trạng thái');
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const fetchTopProducts = useCallback(async () => {
    setLoadingTopProducts(true);
    setErrorTopProducts(null);
    try {
      const res = await api.get('/admin/dashboard/top-products');
      setTopProducts(res.data.data || []);
    } catch (err) {
      setErrorTopProducts(err.response?.data?.message || 'Không thể tải sản phẩm bán chạy');
    } finally {
      setLoadingTopProducts(false);
    }
  }, []);

  useEffect(() => {
    fetchCards();
    fetchAllRevenueCharts();
    fetchOrderStatus();
    fetchTopProducts();
  }, [fetchCards, fetchAllRevenueCharts, fetchOrderStatus, fetchTopProducts]);

  // Sub-filter handlers
  const handleDayRangeChange = (nextDays) => {
    setDayRange(nextDays);
    setSwitchingRevenue(true);
    api
      .get('/admin/dashboard/charts/revenue', { params: { period: 'day', days: nextDays } })
      .then((res) => {
        setRevenueSeries((prev) => ({ ...prev, day: res.data?.data || [] }));
      })
      .catch(() => {})
      .finally(() => setSwitchingRevenue(false));
  };

  const handleYearChange = (nextYear) => {
    setSelectedYear(nextYear);
    setSwitchingRevenue(true);
    api
      .get('/admin/dashboard/charts/revenue', { params: { period: 'month', year: nextYear } })
      .then((res) => {
        setRevenueSeries((prev) => ({ ...prev, month: res.data?.data || [] }));
      })
      .catch(() => {})
      .finally(() => setSwitchingRevenue(false));
  };

  // ── 4 KPI Stat Cards Config ─────────────────────────────────────────────────
  const statCards = useMemo(() => {
    if (!cards) return [];
    const totalOrdersCount = Number(cards.tongDonHang) || 0;
    const successOrdersCount = Number(cards.donHangThanhCong) || 0;
    const successRate =
      totalOrdersCount > 0 ? ((successOrdersCount / totalOrdersCount) * 100).toFixed(1) : '0.0';

    const lowStock = Number(cards.sanPhamSapHetHang) || 0;
    const outOfStock = Number(cards.sanPhamHetHang) || 0;
    const returnCount = Number(cards.tongDonDoiTra) || 0;
    const pendingRefundCount = Number(cards.choHoanTien) || 0;
    const refundedCount = Number(cards.daHoanTienCount) || 0;

    return [
      {
        id: 'doanh-thu-tong',
        label: 'Doanh thu tích lũy',
        value: formatVND(cards.doanhThuTong ?? cards.doanhThuNam ?? 0),
        subtext: `Tháng này: ${formatVND(cards.doanhThuThang || 0)}`,
        icon: DollarSign,
        iconBg: 'bg-brand-50 text-brand-700',
        badgeClass: 'bg-brand-50 text-brand-700 border border-brand-200',
        badgeText: 'Tích lũy',
        onClick: () => navigate('/admin/analytics'),
      },
      {
        id: 'don-hang-thanh-cong',
        label: 'Đơn hàng thành công',
        value: `${successOrdersCount.toLocaleString('vi-VN')} đơn`,
        subtext: `Trên tổng ${totalOrdersCount.toLocaleString('vi-VN')} đơn hàng`,
        icon: CheckCircle2,
        iconBg: 'bg-status-success-bg text-status-success',
        badgeClass: 'bg-status-success-bg text-status-success-text border border-status-success-border',
        badgeText: `${successRate}% tỷ lệ`,
        onClick: () => navigate('/admin/orders'),
      },
      {
        id: 'san-pham-sap-het-hang',
        label: 'Sản phẩm sắp hết hàng',
        value: `${lowStock.toLocaleString('vi-VN')} SP`,
        subtext:
          outOfStock > 0
            ? `Có thêm ${outOfStock} SP đã hết hàng (0 máy)`
            : 'Ngưỡng cảnh báo tồn kho < 5 máy',
        icon: AlertTriangle,
        iconBg: 'bg-status-warning-bg text-status-warning',
        badgeClass:
          lowStock > 0 || outOfStock > 0
            ? 'bg-status-warning-bg text-status-warning-text border border-status-warning-border'
            : 'bg-surface-subtle text-ink-muted border border-line',
        badgeText: lowStock > 0 ? 'Cần nhập thêm' : 'Ổn định',
        onClick: () => navigate('/admin/inventory', { state: { stockFilter: 'low_stock' } }),
      },
      {
        id: 'tong-don-doi-tra',
        label: 'Hoàn tiền hủy đơn Online',
        value: `${returnCount.toLocaleString('vi-VN')} đơn`,
        subtext: `Đã hoàn: ${refundedCount} · Chờ hoàn: ${pendingRefundCount}`,
        icon: RotateCcw,
        iconBg: 'bg-status-danger-bg text-status-danger',
        badgeClass:
          pendingRefundCount > 0
            ? 'bg-status-danger-bg text-status-danger-text border border-status-danger-border'
            : 'bg-surface-subtle text-ink-muted border border-line',
        badgeText: pendingRefundCount > 0 ? `${pendingRefundCount} chờ hoàn` : 'Đã xử lý',
        onClick: () => navigate('/admin/returns'),
      },
    ];
  }, [cards, navigate]);

  // ── Revenue Chart Active Series & Totals ────────────────────────────────────
  const activeRevenueChart = revenueSeries[timeFrame] || [];
  const maxRevenue = activeRevenueChart.length
    ? Math.max(...activeRevenueChart.map((d) => Number(d.doanhThu) || 0), 1)
    : 1;
  const periodRevenueSum = activeRevenueChart.reduce((s, d) => s + (Number(d.doanhThu) || 0), 0);
  const periodOrderSum = activeRevenueChart.reduce((s, d) => s + (Number(d.soDon) || 0), 0);

  const chartSubtitle = useMemo(() => {
    if (timeFrame === 'day') return `Doanh thu theo ngày (${dayRange} ngày gần nhất)`;
    if (timeFrame === 'year') return 'So sánh doanh thu tăng trưởng theo các năm';
    return `Doanh thu 12 tháng trong năm ${selectedYear}`;
  }, [timeFrame, dayRange, selectedYear]);

  // ── PieChart totals ─────────────────────────────────────────────────────────
  const totalOrdersPie = orderStatus.reduce((sum, d) => sum + (Number(d.soLuong) || 0), 0);

  // ── Top 5 Revenue Totals & Rank Styles ──────────────────────────────────────
  const totalTop5Revenue = topProducts.reduce(
    (sum, p) => sum + (Number(p.TongDoanhThu) || 0),
    0
  );

  const rankStyle = (index) => {
    if (index === 0) return 'bg-status-warning-bg text-status-warning-text border border-status-warning-border';
    if (index === 1) return 'bg-surface-subtle text-ink-secondary border border-line-strong';
    if (index === 2) return 'bg-accent-50 text-accent-700 border border-accent-200';
    return 'bg-surface-subtle text-ink-muted';
  };

  const rankBarColor = (index) => {
    if (index === 0) return '#D97706';
    if (index === 1) return '#475569';
    if (index === 2) return '#EA580C';
    return '#2563EB';
  };

  const handleRefreshAll = () => {
    fetchCards();
    fetchAllRevenueCharts({ silent: true });
    fetchOrderStatus();
    fetchTopProducts();
  };

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Top Title & Quick Actions ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight">
            Tổng quan hoạt động kinh doanh
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Theo dõi doanh thu, đơn hàng thành công, cảnh báo tồn kho và hoàn tiền hủy đơn Online toàn hệ thống
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => navigate('/admin/analytics')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Báo cáo chi tiết</span>
          </button>

          <button
            type="button"
            onClick={handleRefreshAll}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
            title="Làm mới dữ liệu"
          >
            <RefreshCw
              aria-hidden="true"
              className={`w-3.5 h-3.5 ${
                loadingCards || loadingRevenue || switchingRevenue ? 'animate-spin text-brand-600' : ''
              }`}
            />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* ── Error (Cards) ── */}
      {errorCards && <ErrorAlert message={errorCards} onRetry={fetchCards} />}

      {/* ── 4 KPI Stat Cards Grid ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {loadingCards
          ? Array.from({ length: 4 }).map((_, i) => <StatCardSkeleton key={i} />)
          : statCards.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={card.onClick}
                className="text-left bg-surface-card border border-line hover:border-brand-300 rounded-2xl p-5 transition-colors group cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3.5">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                      <card.icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap ${card.badgeClass}`}
                    >
                      {card.badgeText}
                    </span>
                  </div>

                  <p className="text-xs font-semibold text-ink-muted">
                    {card.label}
                  </p>
                  <p className="font-display text-2xl font-extrabold text-ink leading-tight tracking-tight mt-1 tabular-nums truncate">
                    {card.value}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 mt-3.5 pt-3 border-t border-line-subtle">
                  <p className="text-xs text-ink-muted font-medium truncate">
                    {card.subtext}
                  </p>
                  <ArrowRight
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-ink-subtle group-hover:text-brand-700 group-hover:translate-x-0.5 transition-all shrink-0"
                  />
                </div>
              </button>
            ))}
      </div>

      {/* ── Charts Row (8 cols Revenue + 4 cols Order Status) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Revenue Chart with smooth Day / Month / Year filter */}
        <div className="lg:col-span-8 bg-surface-card border border-line rounded-2xl p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-brand-700" aria-hidden="true" />
                  Biểu đồ doanh thu
                </h3>
                {switchingRevenue && (
                  <RefreshCw className="w-3.5 h-3.5 text-brand-600 animate-spin" aria-hidden="true" />
                )}
              </div>
              <p className="text-xs text-ink-muted mt-0.5">{chartSubtitle}</p>
            </div>

            {/* Segmented Controls: Ngày / Tháng / Năm */}
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Lọc biểu đồ doanh thu theo Ngày, Tháng, Năm"
                className="inline-flex items-center p-1 rounded-xl bg-surface-subtle"
              >
                {TIME_FRAMES.map((tf) => {
                  const active = timeFrame === tf.id;
                  return (
                    <button
                      key={tf.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTimeFrame(tf.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-surface-card text-brand-700'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {tf.label}
                    </button>
                  );
                })}
              </div>

              {timeFrame === 'day' && (
                <select
                  aria-label="Khoảng ngày hiển thị"
                  value={dayRange}
                  onChange={(e) => handleDayRangeChange(Number(e.target.value))}
                  className="bg-surface-card border border-line text-ink-secondary text-xs rounded-xl px-2.5 py-1.5 font-medium focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 cursor-pointer"
                >
                  <option value={7}>7 ngày qua</option>
                  <option value={14}>14 ngày qua</option>
                  <option value={30}>30 ngày qua</option>
                </select>
              )}

              {timeFrame === 'month' && (
                <select
                  aria-label="Năm thống kê"
                  value={selectedYear}
                  onChange={(e) => handleYearChange(Number(e.target.value))}
                  className="bg-surface-card border border-line text-ink-secondary text-xs rounded-xl px-2.5 py-1.5 font-medium focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 cursor-pointer"
                >
                  {[currentYear, currentYear - 1, currentYear - 2].map((y) => (
                    <option key={y} value={y}>
                      Năm {y}
                    </option>
                  ))}
                </select>
              )}

              {/* Chart Visual Style Toggle (Area / Bar) */}
              <div className="inline-flex items-center p-1 rounded-xl bg-surface-subtle">
                <button
                  type="button"
                  onClick={() => setChartStyle('area')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    chartStyle === 'area'
                      ? 'bg-surface-card text-ink'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Đường
                </button>
                <button
                  type="button"
                  onClick={() => setChartStyle('bar')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    chartStyle === 'bar'
                      ? 'bg-surface-card text-ink'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Cột
                </button>
              </div>
            </div>
          </div>

          {/* Period Summary Strip (flat tonal band, no nested card border) */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-3.5 py-2.5 mb-4 rounded-xl bg-surface-subtle/75 text-xs">
            <div className="flex items-center gap-1.5 text-ink-secondary">
              <Calendar className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
              <span>Tổng doanh thu kỳ đang xem:</span>
              <strong className="text-ink font-bold tabular-nums">{formatVND(periodRevenueSum)}</strong>
            </div>
            <span className="text-line-strong hidden sm:inline" aria-hidden="true">|</span>
            <div className="flex items-center gap-1.5 text-ink-secondary">
              <span>Đơn hoàn thành:</span>
              <strong className="text-status-success-text font-bold tabular-nums">
                {periodOrderSum.toLocaleString('vi-VN')} đơn
              </strong>
            </div>
          </div>

          {loadingRevenue ? (
            <SkeletonBox className="h-64" />
          ) : errorRevenue ? (
            <ErrorAlert message={errorRevenue} onRetry={() => fetchAllRevenueCharts()} />
          ) : activeRevenueChart.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-ink-subtle gap-2">
              <BarChart3 className="w-8 h-8 opacity-40" aria-hidden="true" />
              <p className="text-sm font-medium">Chưa có dữ liệu doanh thu</p>
            </div>
          ) : (
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                {chartStyle === 'bar' ? (
                  <BarChart
                    data={activeRevenueChart}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#475569', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      dy={6}
                    />
                    <YAxis
                      tick={{ fill: '#475569', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatShort(v)}
                      domain={[0, Math.ceil(maxRevenue * 1.15)]}
                      width={52}
                    />
                    <Tooltip
                      content={<CustomRevenueTooltip />}
                      cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }}
                    />
                    <Bar
                      dataKey="doanhThu"
                      fill="#2563EB"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                      animationDuration={350}
                    />
                  </BarChart>
                ) : (
                  <AreaChart
                    data={activeRevenueChart}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="dashAreaFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2563EB" stopOpacity={0.18} />
                        <stop offset="100%" stopColor="#2563EB" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#475569', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      dy={6}
                    />
                    <YAxis
                      tick={{ fill: '#475569', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatShort(v)}
                      domain={[0, Math.ceil(maxRevenue * 1.15)]}
                      width={52}
                    />
                    <Tooltip
                      content={<CustomRevenueTooltip />}
                      cursor={{ stroke: '#CBD5E1', strokeWidth: 1, strokeDasharray: '4 4' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="doanhThu"
                      stroke="#2563EB"
                      strokeWidth={2.5}
                      fill="url(#dashAreaFill)"
                      dot={{ fill: '#2563EB', r: 3.5, strokeWidth: 2, stroke: '#FFFFFF' }}
                      activeDot={{ r: 5.5, fill: '#1D4ED8', strokeWidth: 2, stroke: '#DBEAFE' }}
                      animationDuration={350}
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Order Status Donut Chart */}
        <div className="lg:col-span-4 bg-surface-card border border-line rounded-2xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="font-display text-base font-bold text-ink">Phân bổ trạng thái đơn hàng</h3>
            <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
              Tổng cộng {totalOrdersPie.toLocaleString('vi-VN')} đơn hàng
            </p>
          </div>

          {loadingStatus ? (
            <SkeletonBox className="h-64" />
          ) : errorStatus ? (
            <ErrorAlert message={errorStatus} onRetry={fetchOrderStatus} />
          ) : orderStatus.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-ink-subtle gap-2">
              <ShoppingCart className="w-8 h-8 opacity-40" aria-hidden="true" />
              <p className="text-sm font-medium">Chưa có dữ liệu đơn hàng</p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between">
              <div className="relative h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={orderStatus}
                      dataKey="soLuong"
                      nameKey="trangThai"
                      cx="50%"
                      cy="50%"
                      outerRadius={72}
                      innerRadius={46}
                      paddingAngle={2.5}
                      strokeWidth={0}
                    >
                      {orderStatus.map((entry, index) => (
                        <Cell
                          key={entry.trangThai}
                          fill={
                            STATUS_MAP[entry.trangThai]?.color ||
                            FALLBACK_COLORS[index % FALLBACK_COLORS.length]
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomPieTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="font-display text-lg font-extrabold text-ink tabular-nums">
                    {totalOrdersPie.toLocaleString('vi-VN')}
                  </span>
                  <span className="text-[11px] font-medium text-ink-muted">
                    Đơn hàng
                  </span>
                </div>
              </div>

              {/* Legend */}
              <div className="mt-3 pt-3 border-t border-line-subtle space-y-1.5 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
                {orderStatus.map((entry, index) => {
                  const color =
                    STATUS_MAP[entry.trangThai]?.color ||
                    FALLBACK_COLORS[index % FALLBACK_COLORS.length];
                  const pct =
                    totalOrdersPie > 0
                      ? ((entry.soLuong / totalOrdersPie) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <div
                      key={entry.trangThai}
                      className="flex items-center justify-between text-xs py-1 px-2 rounded-lg hover:bg-surface-subtle transition-colors"
                    >
                      <span className="flex items-center gap-2 text-ink-secondary min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <span className="truncate font-medium">
                          {getOrderStatusDisplayLabel(entry.trangThai)}
                        </span>
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0 ml-2 tabular-nums">
                        <span className="font-bold text-ink">
                          {entry.soLuong.toLocaleString('vi-VN')}
                        </span>
                        <span className="text-ink-subtle w-11 text-right font-mono text-[11px]">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Top 5 Sản phẩm bán chạy nhất ── */}
      <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-4 border-b border-line-subtle">
          <div>
            <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
              <Award className="w-4 h-4 text-status-warning" aria-hidden="true" />
              Top 5 sản phẩm bán chạy nhất
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Xếp hạng theo số lượng đã bán thành công và tổng doanh thu mang lại
            </p>
          </div>
          {topProducts.length > 0 && (
            <span className="text-xs font-medium text-ink-secondary bg-surface-subtle px-3 py-1.5 rounded-lg self-start sm:self-auto tabular-nums">
              Tổng DT Top 5: <strong className="text-ink font-bold">{formatVND(totalTop5Revenue)}</strong>
            </span>
          )}
        </div>

        {loadingTopProducts ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <SkeletonBox className="w-7 h-7 rounded-full shrink-0" />
                <SkeletonBox className="w-11 h-11 rounded-xl shrink-0" />
                <div className="flex-1 space-y-2">
                  <SkeletonBox className="h-3.5 w-2/3 rounded" />
                  <SkeletonBox className="h-2.5 w-1/3 rounded" />
                </div>
                <SkeletonBox className="h-5 w-20 rounded shrink-0" />
                <SkeletonBox className="h-5 w-28 rounded shrink-0" />
              </div>
            ))}
          </div>
        ) : errorTopProducts ? (
          <div className="p-5">
            <ErrorAlert message={errorTopProducts} onRetry={fetchTopProducts} />
          </div>
        ) : topProducts.length === 0 ? (
          <div className="py-12 px-4 flex flex-col items-center justify-center text-ink-subtle gap-2 text-center">
            <Package className="w-9 h-9 opacity-35" aria-hidden="true" />
            <p className="text-sm font-semibold text-ink-secondary">
              Chưa có dữ liệu sản phẩm bán chạy
            </p>
            <p className="text-xs text-ink-muted">
              Top 5 máy bán chạy sẽ tự động cập nhật khi có đơn hàng giao thành công
            </p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto lg:overflow-x-visible">
            <table className="w-full text-left text-ink-secondary">
              <thead className="bg-surface-subtle/70 text-[11px] font-semibold text-ink-muted uppercase tracking-wider border-b border-line">
                <tr>
                  <th className="px-5 py-3 w-14 text-center">#</th>
                  <th className="px-4 py-3">Sản phẩm</th>
                  <th className="px-4 py-3 text-right w-32">Tồn kho</th>
                  <th className="px-4 py-3 w-52">Số lượng đã bán</th>
                  <th className="px-5 py-3 text-right w-48">Tổng doanh thu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle text-sm">
                {topProducts.map((product, index) => {
                  const maxSold = Math.max(Number(topProducts[0]?.SoLuongDaBan) || 1, 1);
                  const soldQty = Number(product.SoLuongDaBan) || 0;
                  const totalRev =
                    Number(product.TongDoanhThu) || soldQty * (Number(product.Gia) || 0);
                  const barPct = Math.round((soldQty / maxSold) * 100);
                  const revShare =
                    totalTop5Revenue > 0 ? ((totalRev / totalTop5Revenue) * 100).toFixed(1) : '0.0';

                  return (
                    <tr
                      key={product.MaSanPham}
                      className="hover:bg-surface-subtle/50 transition-colors group"
                    >
                      {/* Rank */}
                      <td className="px-5 py-3.5 text-center">
                        <span
                          className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-xs font-bold tabular-nums ${rankStyle(
                            index
                          )}`}
                        >
                          {index + 1}
                        </span>
                      </td>

                      {/* Hình ảnh & Tên máy */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <ProductThumb src={product.Anh} alt={product.TenSanPham} />
                          <div className="min-w-0">
                            <p className="font-semibold text-ink group-hover:text-brand-700 transition-colors truncate">
                              {product.TenSanPham}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-ink-muted mt-0.5 tabular-nums">
                              {product.TenNhaSanXuat && (
                                <span className="font-medium text-ink-secondary">
                                  {product.TenNhaSanXuat}
                                </span>
                              )}
                              {product.TenNhaSanXuat && <span aria-hidden="true">·</span>}
                              <span>Đơn giá: {formatVND(product.Gia)}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Tồn kho */}
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            (product.TonKho || 0) <= 0
                              ? 'bg-status-danger-bg text-status-danger-text border border-status-danger-border'
                              : (product.TonKho || 0) < 5
                              ? 'bg-status-warning-bg text-status-warning-text border border-status-warning-border'
                              : 'bg-surface-subtle text-ink-secondary'
                          }`}
                        >
                          {(product.TonKho ?? 0).toLocaleString('vi-VN')} máy
                        </span>
                      </td>

                      {/* Số lượng đã bán */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                          <span className="font-bold text-ink text-sm">
                            {soldQty.toLocaleString('vi-VN')}
                          </span>
                          <span className="text-[11px] text-ink-muted">máy đã bán</span>
                        </div>
                        <div className="h-1.5 bg-surface-subtle rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${barPct}%`,
                              backgroundColor: rankBarColor(index),
                            }}
                          />
                        </div>
                      </td>

                      {/* Tổng doanh thu */}
                      <td className="px-5 py-3.5 text-right tabular-nums">
                        <p className="font-display font-bold text-status-success-text text-sm sm:text-base">
                          {formatVND(totalRev)}
                        </p>
                        <p className="text-[11px] text-ink-muted mt-0.5">
                          Chiếm {revShare}% Top 5
                        </p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default DashboardPage;
