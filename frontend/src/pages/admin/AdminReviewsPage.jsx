import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  MessageSquare,
  Star,
  Clock,
  Search,
  RefreshCw,
  AlertCircle,
  Send,
  Trash2,
  ShieldCheck,
  Package,
  ThumbsUp,
  X,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Reply,
  Image as ImageIcon,
} from 'lucide-react';
import api from '../../services/api';
import Pagination from '../../components/common/Pagination';
import ConfirmDeleteModal from '../../components/admin/ConfirmDeleteModal';

const ITEMS_PER_PAGE = 8;

const REPLY_STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'UNREPLIED', label: 'Chưa phản hồi' },
  { id: 'REPLIED', label: 'Đã phản hồi' },
];

const STAR_OPTIONS = [
  { value: 'ALL', label: 'Tất cả sao' },
  { value: '5', label: '5 sao' },
  { value: '4', label: '4 sao' },
  { value: '3', label: '3 sao' },
  { value: '2', label: '2 sao' },
  { value: '1', label: '1 sao' },
];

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

const formatDateTime = (dateValue) => {
  if (!dateValue) return '—';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const extractVariantLabel = (review) => {
  if (review.TenBienThe) return review.TenBienThe;
  if (review.BienThe) return review.BienThe;

  const details = review.ChiTietDanhGia;
  if (!details || typeof details !== 'object') return null;

  const direct =
    details.TenBienThe ||
    details.BienThe ||
    details.PhanLoai ||
    details.variant;
  if (direct) return String(direct);

  const parts = [details.MauSac || details.color, details.DungLuong || details.storage || details.BoNho]
    .filter(Boolean)
    .map(String);
  return parts.length > 0 ? parts.join(' - ') : null;
};

const StarRating = ({ rating, size = 'w-4 h-4' }) => {
  const score = Math.max(0, Math.min(5, Number(rating) || 0));
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${score} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${size} ${
            star <= score
              ? 'text-amber-400 fill-amber-400'
              : 'text-line-strong fill-surface-subtle'
          }`}
        />
      ))}
    </div>
  );
};

/**
 * Trang Quản lý Đánh giá sản phẩm (Admin)
 * Cho phép theo dõi, lọc theo trạng thái phản hồi/số sao, phản hồi dưới danh nghĩa SmartZone Official và xóa đánh giá vi phạm.
 */
const AdminReviewsPage = () => {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters & Pagination
  const [replyFilter, setReplyFilter] = useState('ALL'); // ALL | UNREPLIED | REPLIED
  const [starFilter, setStarFilter] = useState('ALL'); // ALL | 1..5
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Quick Reply State
  const [activeReplyId, setActiveReplyId] = useState(null);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [submittingReplyId, setSubmittingReplyId] = useState(null);

  // Delete Modal & Image Lightbox State
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/admin/reviews');
      setReviews(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách đánh giá');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  // Lock body scroll & Escape listener khi modal / lightbox đang mở
  useEffect(() => {
    const hasOverlay = Boolean(deleteTarget) || Boolean(previewImage);
    document.body.style.overflow = hasOverlay ? 'hidden' : '';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (previewImage) {
          setPreviewImage(null);
        } else if (deleteTarget && !deleting) {
          setDeleteTarget(null);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [deleteTarget, deleting, previewImage]);

  // KPI Stats tính trên toàn bộ danh sách đánh giá
  const stats = useMemo(() => {
    const total = reviews.length;
    const unreplied = reviews.filter((r) => !r.isReplied).length;
    const replied = total - unreplied;
    const avgRating =
      total > 0
        ? (reviews.reduce((sum, r) => sum + Number(r.SoSao || 0), 0) / total).toFixed(1)
        : '0.0';
    return { total, unreplied, replied, avgRating };
  }, [reviews]);

  // Lọc theo trạng thái phản hồi, số sao và từ khóa
  const filteredReviews = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return reviews.filter((r) => {
      if (replyFilter === 'UNREPLIED' && r.isReplied) return false;
      if (replyFilter === 'REPLIED' && !r.isReplied) return false;

      if (starFilter !== 'ALL' && Number(r.SoSao) !== Number(starFilter)) {
        return false;
      }

      if (!q) return true;

      return (
        String(r.MaDanhGia).includes(q) ||
        (r.TenNguoiDung || '').toLowerCase().includes(q) ||
        (r.EmailNguoiDung || '').toLowerCase().includes(q) ||
        (r.TenSanPham || '').toLowerCase().includes(q) ||
        (r.NoiDung || '').toLowerCase().includes(q)
      );
    });
  }, [reviews, replyFilter, starFilter, searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [replyFilter, starFilter, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredReviews.length / ITEMS_PER_PAGE));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedReviews = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredReviews.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredReviews, currentPage]);

  const handleToggleReplyBox = (reviewId) => {
    setActiveReplyId((prev) => (prev === reviewId ? null : reviewId));
  };

  const handleReplyDraftChange = (reviewId, value) => {
    setReplyDrafts((prev) => ({ ...prev, [reviewId]: value }));
  };

  const handleSubmitReply = async (e, reviewId) => {
    e.preventDefault();
    const content = (replyDrafts[reviewId] || '').trim();
    if (!content) {
      toast.error('Vui lòng nhập nội dung phản hồi');
      return;
    }

    setSubmittingReplyId(reviewId);
    try {
      const res = await api.post(`/admin/reviews/${reviewId}/reply`, {
        NoiDung: content,
      });
      const newReply = res.data?.data;

      setReviews((prev) =>
        prev.map((item) => {
          if (item.MaDanhGia !== reviewId) return item;
          const updatedReplies = [...(item.replies || []), newReply].filter(Boolean);
          return {
            ...item,
            replies: updatedReplies,
            replyCount: updatedReplies.length,
            isReplied: true,
            replyStatus: 'replied',
          };
        })
      );

      setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));
      setActiveReplyId(null);
      toast.success('Đã gửi phản hồi đánh giá');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể gửi phản hồi');
    } finally {
      setSubmittingReplyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/reviews/${deleteTarget.MaDanhGia}`);
      setReviews((prev) => prev.filter((item) => item.MaDanhGia !== deleteTarget.MaDanhGia));
      toast.success('Đã xóa đánh giá vi phạm');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa đánh giá');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <MessageSquare className="w-6 h-6 text-brand-600 shrink-0" aria-hidden="true" />
            <span>Quản lý Đánh giá</span>
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            Theo dõi nhận xét của khách hàng, phản hồi chính thức từ Quản trị viên và xử lý đánh giá vi phạm.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchReviews}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary text-xs font-semibold hover:bg-surface-subtle hover:text-ink transition-colors disabled:opacity-60 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-600' : ''}`} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </div>

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface-card rounded-2xl border border-line p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">
              Tổng số đánh giá
            </p>
            <p className="font-display text-2xl font-bold text-ink tabular-nums mt-1">{stats.total}</p>
            <p className="text-xs text-ink-subtle tabular-nums mt-0.5">
              {stats.replied} đánh giá đã phản hồi
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-line p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">
              Đánh giá chưa phản hồi
            </p>
            <p className="font-display text-2xl font-bold text-status-warning-strong tabular-nums mt-1">{stats.unreplied}</p>
            <p className="text-xs text-ink-subtle mt-0.5">
              Cần kiểm tra &amp; phản hồi khách hàng
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-warning-bg text-status-warning-strong flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-line p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">
              Điểm đánh giá trung bình
            </p>
            <div className="flex items-baseline gap-1.5 mt-1">
              <p className="font-display text-2xl font-bold text-ink tabular-nums">{stats.avgRating}</p>
              <span className="text-sm font-medium text-ink-subtle tabular-nums">/ 5.0</span>
            </div>
            <div className="mt-1">
              <StarRating rating={Math.round(Number(stats.avgRating))} size="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-success-bg text-status-success-strong flex items-center justify-center shrink-0">
            <Star className="w-5 h-5 fill-current" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* ── Filter Bar ── */}
      <div className="bg-surface-card rounded-2xl border border-line p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Tabs Trạng thái phản hồi */}
          <div className="flex flex-wrap items-center gap-1 bg-surface-subtle p-1 rounded-xl w-fit">
            {REPLY_STATUS_TABS.map((tab) => {
              const isActive = replyFilter === tab.id;
              const count =
                tab.id === 'ALL'
                  ? stats.total
                  : tab.id === 'UNREPLIED'
                  ? stats.unreplied
                  : stats.replied;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReplyFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-brand-700 text-white'
                      : 'text-ink-secondary hover:text-ink hover:bg-surface-hover'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-surface-card text-ink-muted'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Star filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:max-w-xl justify-end">
            {/* Lọc theo số sao */}
            <div className="flex items-center gap-2">
              <select
                value={starFilter}
                onChange={(e) => setStarFilter(e.target.value)}
                aria-label="Lọc theo số sao"
                className="w-full sm:w-40 px-3 py-2 rounded-xl border border-line bg-surface-subtle text-sm font-medium text-ink-secondary focus:outline-none focus:bg-surface-card focus:ring-2 focus:ring-brand-600/15 focus:border-brand-600 cursor-pointer"
              >
                {STAR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Ô tìm kiếm */}
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm theo tên khách, sản phẩm, nội dung..."
                className="w-full pl-9 pr-9 py-2 rounded-xl border border-line bg-surface-subtle text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-surface-card focus:ring-2 focus:ring-brand-600/15 focus:border-brand-600 transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-subtle hover:text-ink cursor-pointer"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Content Area ── */}
      {loading ? (
        <div className="bg-surface-card rounded-2xl border border-line p-12 flex flex-col items-center justify-center text-ink-muted">
          <Loader2 className="w-8 h-8 text-brand-600 animate-spin mb-3" aria-hidden="true" />
          <p className="text-sm font-medium">Đang tải danh sách đánh giá...</p>
        </div>
      ) : error ? (
        <div className="bg-surface-card rounded-2xl border border-status-danger-border p-10 flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 rounded-2xl bg-status-danger-bg text-status-danger flex items-center justify-center mb-3">
            <AlertCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="font-display text-base font-semibold text-ink">Đã xảy ra lỗi</h3>
          <p className="text-sm text-ink-muted mt-1 max-w-md">{error}</p>
          <button
            type="button"
            onClick={fetchReviews}
            className="mt-4 px-4 py-2 rounded-xl bg-brand-700 text-white text-sm font-semibold hover:bg-brand-800 transition-colors cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="bg-surface-card rounded-2xl border border-line p-12 flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-surface-subtle text-ink-subtle flex items-center justify-center mb-3">
            <MessageSquare className="w-7 h-7" aria-hidden="true" />
          </div>
          <h3 className="font-display text-base font-semibold text-ink">
            Không có đánh giá nào phù hợp
          </h3>
          <p className="text-sm text-ink-muted mt-1 max-w-md">
            Thử thay đổi bộ lọc trạng thái, số sao hoặc từ khóa tìm kiếm để xem các đánh giá khác.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {paginatedReviews.map((review) => {
            const variantLabel = extractVariantLabel(review);
            const isReplyBoxOpen = activeReplyId === review.MaDanhGia;
            const isSubmittingThis = submittingReplyId === review.MaDanhGia;
            const draftText = replyDrafts[review.MaDanhGia] || '';
            const customerInitial = (review.TenNguoiDung || 'K').charAt(0).toUpperCase();

            return (
              <article
                key={review.MaDanhGia}
                className="bg-surface-card rounded-2xl border border-line p-5 space-y-4"
              >
                {/* Top Row: Customer Info + Status + Actions */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    {review.AnhDaiDienNguoiDung ? (
                      <img
                        src={formatImageUrl(review.AnhDaiDienNguoiDung)}
                        alt={review.TenNguoiDung}
                        className="w-11 h-11 rounded-full object-cover border border-line shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-brand-700 text-white font-bold text-sm flex items-center justify-center shrink-0">
                        {customerInitial}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink text-sm">
                          {review.TenNguoiDung || 'Khách hàng'}
                        </span>
                        {review.isReplied ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            <span>Đã phản hồi</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>Chưa phản hồi</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-xs text-ink-muted">
                        {review.EmailNguoiDung && <span>{review.EmailNguoiDung}</span>}
                        <span aria-hidden="true">•</span>
                        <span className="tabular-nums">{formatDateTime(review.NgayDanhGia)}</span>
                      </div>

                      <div className="flex items-center gap-2 mt-1.5">
                        <StarRating rating={review.SoSao} />
                        <span className="text-xs font-semibold text-ink-secondary tabular-nums">
                          {review.SoSao}/5 sao
                        </span>
                        {review.SoLuotThich > 0 && (
                          <span className="inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums ml-2">
                            <ThumbsUp className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                            <span>{review.SoLuotThich}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 self-start shrink-0">
                    {!(Array.isArray(review.replies) && review.replies.length > 0) && (
                      <button
                        type="button"
                        onClick={() => handleToggleReplyBox(review.MaDanhGia)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          isReplyBoxOpen
                            ? 'bg-brand-50 text-brand-700 border border-brand-200'
                            : 'bg-brand-700 text-white hover:bg-brand-800'
                        }`}
                      >
                        <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isReplyBoxOpen ? 'Đóng khung' : 'Phản hồi'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(review)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-status-danger-border bg-status-danger-bg text-status-danger-text text-xs font-semibold hover:bg-status-danger-border/35 transition-colors cursor-pointer"
                      title="Xóa đánh giá vi phạm"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Xóa</span>
                    </button>
                  </div>
                </div>

                {/* Product & Variant Info (flat tonal surface, zero nested border) */}
                <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-subtle/75">
                  {review.AnhSanPham ? (
                    <img
                      src={formatImageUrl(review.AnhSanPham)}
                      alt={review.TenSanPham}
                      className="w-11 h-11 rounded-lg object-cover border border-line bg-surface-card shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-surface-hover text-ink-subtle flex items-center justify-center shrink-0">
                      <Package className="w-5 h-5" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink-subtle">Sản phẩm đã mua</p>
                    <p className="text-sm font-semibold text-ink truncate">
                      {review.TenSanPham}
                    </p>
                    {variantLabel && (
                      <p className="text-xs text-ink-muted mt-0.5">
                        Phân loại: <span className="font-medium text-ink-secondary">{variantLabel}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Review Comment */}
                <div className="text-sm text-ink-secondary leading-relaxed whitespace-pre-line">
                  {review.NoiDung || (
                    <span className="italic text-ink-subtle">Khách hàng không để lại nội dung bình luận.</span>
                  )}
                </div>

                {/* Review Images */}
                {Array.isArray(review.Anh) && review.Anh.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                      <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ảnh đánh giá từ khách hàng ({review.Anh.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {review.Anh.map((imgUrl, idx) => {
                        const resolvedUrl = formatImageUrl(imgUrl);
                        return (
                          <button
                            key={`${review.MaDanhGia}-img-${idx}`}
                            type="button"
                            onClick={() => setPreviewImage(resolvedUrl)}
                            className="w-20 h-20 rounded-xl overflow-hidden border border-line bg-surface-subtle hover:border-brand-600 transition-colors cursor-pointer"
                          >
                            <img
                              src={resolvedUrl}
                              alt={`Ảnh đánh giá ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Existing Replies (flat tonal replies, no nested borders or accent bars) */}
                {Array.isArray(review.replies) && review.replies.length > 0 && (
                  <div className="pl-3 sm:pl-5 space-y-2.5 pt-1">
                    {review.replies.map((rep) => {
                      const isOfficial = rep.isAdmin || Number(rep.MaVaiTro) === 1;
                      return (
                        <div
                          key={rep.MaTraLoi}
                          className={`rounded-xl p-3.5 text-sm ${
                            isOfficial ? 'bg-brand-50/75' : 'bg-surface-subtle/75'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-2">
                              {isOfficial ? (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-700">
                                  <ShieldCheck className="w-4 h-4 text-brand-600" aria-hidden="true" />
                                  <span>Quản trị viên</span>
                                </span>
                              ) : (
                                <span className="text-xs font-semibold text-ink">
                                  {rep.TenNguoiTraLoi || 'Người dùng'}
                                </span>
                              )}
                              {isOfficial && (
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-brand-700 text-white">
                                  QTV
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-ink-subtle tabular-nums">
                              {formatDateTime(rep.NgayTraLoi)}
                            </span>
                          </div>
                          <p className="text-ink-secondary leading-relaxed whitespace-pre-line">
                            {rep.NoiDung}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quick Reply Form (flat tonal container) */}
                {isReplyBoxOpen && (
                  <form
                    onSubmit={(e) => handleSubmitReply(e, review.MaDanhGia)}
                    className="rounded-xl bg-brand-50/60 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700">
                        <ShieldCheck className="w-4 h-4 text-brand-600" aria-hidden="true" />
                        <span>Phản hồi dưới danh nghĩa Quản trị viên</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveReplyId(null)}
                        className="text-xs text-ink-muted hover:text-ink cursor-pointer"
                      >
                        Đóng
                      </button>
                    </div>

                    <textarea
                      rows={3}
                      value={draftText}
                      onChange={(e) => handleReplyDraftChange(review.MaDanhGia, e.target.value)}
                      placeholder="Nhập nội dung phản hồi gửi tới khách hàng..."
                      disabled={isSubmittingThis}
                      className="w-full rounded-xl border border-line bg-surface-card px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-600/15 focus:border-brand-600 resize-y"
                      autoFocus
                    />

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveReplyId(null)}
                        disabled={isSubmittingThis}
                        className="px-3.5 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary text-xs font-semibold hover:bg-surface-subtle transition-colors cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingThis || !draftText.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-700 text-white text-xs font-semibold hover:bg-brand-800 transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {isSubmittingThis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>Gửi phản hồi</span>
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}

          {/* Pagination */}
          <div className="rounded-2xl overflow-hidden border border-line">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredReviews.length}
              itemsPerPage={ITEMS_PER_PAGE}
              onPageChange={setCurrentPage}
            />
          </div>
        </div>
      )}

      {/* ── Delete Confirmation Modal ── */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Xóa đánh giá vi phạm?"
        warningText="Hành động này sẽ xóa cả các phản hồi liên quan và không thể hoàn tác."
        description={
          deleteTarget ? (
            <>
              Bạn có chắc chắn muốn xóa đánh giá của khách hàng{' '}
              <strong className="text-status-danger-text font-semibold">
                {deleteTarget.TenNguoiDung}
              </strong>{' '}
              không?
            </>
          ) : null
        }
        loading={deleting}
      />

      {/* ── Image Lightbox Modal ── */}
      {previewImage &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/90"
            onClick={() => setPreviewImage(null)}
          >
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
              aria-label="Đóng xem ảnh"
            >
              <X className="w-6 h-6" aria-hidden="true" />
            </button>
            <img
              src={previewImage}
              alt="Ảnh đánh giá phóng to"
              className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-modal"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body
        )}
    </div>
  );
};

export default AdminReviewsPage;
