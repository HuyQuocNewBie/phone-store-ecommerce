import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  RotateCcw,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  AlertCircle,
  Smartphone,
  User,
  Phone,
  Calendar,
  ZoomIn,
  X,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MessageSquareQuote,
  Banknote,
  ShieldCheck,
  Loader2,
  CreditCard,
  Landmark,
  Wallet,
  Copy,
  Check,
  FileCheck,
  Building2,
  Upload,
  Receipt,
  Trash2,
  Ban,
} from 'lucide-react';
import api from '../../services/api';
import Pagination from '../../components/common/Pagination';
import { formatOrderCode, formatVND, formatDateTime } from '../../utils/formatters';

const formatCurrency = (amount) => formatVND(Number(amount) || 0);
const MAX_RECEIPT_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const isPendingRefundStatus = (status) =>
  status === 'ChoDuyet' || status === 'ChoDuyetHoanTien';

const isCancelOnlineRefund = (item) =>
  item?.LoaiYeuCau === 'HuyDonOnline' || item?.IsCancelOnlineRefund === true;

const REFUND_TABS = [
  { id: 'ALL', label: 'Tất cả yêu cầu hoàn tiền' },
  { id: 'ChoDuyet', label: 'Chờ duyệt hoàn tiền' },
  { id: 'DangHoanTien', label: 'Đang xử lý chuyển tiền' },
  { id: 'DaHoanTien', label: 'Đã hoàn tiền' },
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

/**
 * Phân tích và hiển thị thông tin kênh hoàn tiền hủy đơn Online (VNPay / ZaloPay)
 */
const resolveChannelInfo = (item) => {
  const method = String(
    item?.PhuongThucThanhToan || item?.PhuongThucHoanTien || ''
  ).trim();
  const upper = method.toUpperCase();
  const isVnpay = upper.includes('VNPAY') || upper.includes('VN PAY');
  const isZalopay = upper.includes('ZALO');
  const gatewayName = isVnpay ? 'VNPay' : isZalopay ? 'ZaloPay' : 'VNPay/ZaloPay';

  return {
    key: isVnpay ? 'VNPAY_CANCEL' : isZalopay ? 'ZALOPAY_CANCEL' : 'ONLINE_CANCEL',
    gatewayName,
    label: `Hoàn tiền hủy đơn Online (${gatewayName})`,
    shortLabel: `Hủy đơn ${gatewayName}`,
    channelBadgeClass: 'bg-status-danger-bg text-status-danger-text border-status-danger-border',
    icon: isZalopay ? Wallet : CreditCard,
    isAuto: false,
    description: `Khách hủy đơn đã thanh toán qua ${gatewayName} ở trạng thái Chờ xác nhận. Admin kiểm tra thông tin ngân hàng / VietQR của khách, chuyển khoản hoàn trả và tải ảnh biên lai xác nhận.`,
    guideNote:
      'Admin kiểm tra thông tin tài khoản ngân hàng hoặc quét mã VietQR của khách để chuyển khoản hoàn trả 100% số tiền đã thanh toán, sau đó nhập Mã giao dịch ngân hàng và tải lên ảnh biên lai xác nhận hoàn tất.',
    refPrefix: isVnpay ? 'VNP-CANCEL' : 'ZLP-CANCEL',
  };
};

const AdminRefundsPage = () => {
  const [returnsList, setReturnsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [refundFilter, setRefundFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 5;

  // Modal Giai đoạn 1: Duyệt yêu cầu & tạo lệnh
  const [stage1ModalItem, setStage1ModalItem] = useState(null);
  const [stage1Submitting, setStage1Submitting] = useState(false);

  // Modal Giai đoạn 2: Nhập mã giao dịch đối soát, tải ảnh biên lai & xác nhận đã chuyển tiền
  const [stage2ModalItem, setStage2ModalItem] = useState(null);
  const [stage2Form, setStage2Form] = useState({ maGiaoDich: '', ghiChu: '' });
  const [receiptImage, setReceiptImage] = useState(null); // { file, previewUrl, name, size }
  const [stage2Submitting, setStage2Submitting] = useState(false);
  const receiptInputRef = useRef(null);
  const receiptRef = useRef(null);

  useEffect(() => {
    receiptRef.current = receiptImage;
  }, [receiptImage]);

  useEffect(() => {
    return () => {
      if (receiptRef.current?.previewUrl) {
        URL.revokeObjectURL(receiptRef.current.previewUrl);
      }
    };
  }, []);

  // Clipboard copy state
  const [copiedCode, setCopiedCode] = useState(null);

  // Lightbox Image Viewer
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxImages, setLightboxImages] = useState([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  // Fetch danh sách yêu cầu hoàn tiền hủy đơn Online (HuyDonOnline) từ Admin API
  const fetchPassedReturns = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const res = await api.get('/admin/returns');
      const rawData = Array.isArray(res.data?.data) ? res.data.data : [];
      const cancelOnlineOnly = rawData.filter((r) => isCancelOnlineRefund(r));
      setReturnsList(cancelOnlineOnly);
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể tải danh sách yêu cầu hoàn tiền hủy đơn Online';
      setError(msg);
      if (silent) {
        toast.error(msg, { id: 'admin-refunds-fetch-err' });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPassedReturns();
  }, [fetchPassedReturns]);

  // Keyboard navigation cho Lightbox & Modals
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (lightboxOpen) setLightboxOpen(false);
        else if (stage1ModalItem && !stage1Submitting) setStage1ModalItem(null);
        else if (stage2ModalItem && !stage2Submitting) setStage2ModalItem(null);
      } else if (lightboxOpen) {
        if (e.key === 'ArrowRight') {
          setLightboxIndex((prev) => (prev + 1) % lightboxImages.length);
        } else if (e.key === 'ArrowLeft') {
          setLightboxIndex(
            (prev) => (prev - 1 + lightboxImages.length) % lightboxImages.length
          );
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxOpen, lightboxImages.length, stage1ModalItem, stage1Submitting, stage2ModalItem, stage2Submitting]);

  // Copy mã giao dịch vào bộ nhớ tạm
  const handleCopyCode = (code) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast.success(`Đã sao chép mã giao dịch: ${code}`, { id: `copy-${code}` });
    setTimeout(() => {
      setCopiedCode((curr) => (curr === code ? null : curr));
    }, 2500);
  };

  // 4 Thống kê KPI cốt lõi
  const metrics = useMemo(() => {
    const pendingList = returnsList.filter((r) => isPendingRefundStatus(r.TrangThaiHoanTien));
    const processingList = returnsList.filter((r) => r.TrangThaiHoanTien === 'DangHoanTien');
    const refundedList = returnsList.filter((r) => r.TrangThaiHoanTien === 'DaHoanTien');

    const getRefundAmt = (r) => Number(r.SoTienHoan ?? r.TongTien) || 0;
    const pendingAmount = pendingList.reduce((sum, r) => sum + getRefundAmt(r), 0);
    const processingAmount = processingList.reduce((sum, r) => sum + getRefundAmt(r), 0);
    const refundedAmount = refundedList.reduce((sum, r) => sum + getRefundAmt(r), 0);

    return {
      total: returnsList.length,
      pendingCount: pendingList.length,
      pendingAmount,
      processingCount: processingList.length,
      processingAmount,
      refundedCount: refundedList.length,
      refundedAmount,
    };
  }, [returnsList]);

  // Lọc và tìm kiếm danh sách
  const filteredReturns = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();

    return returnsList.filter((item) => {
      if (refundFilter !== 'ALL') {
        if (refundFilter === 'ChoDuyet') {
          if (!isPendingRefundStatus(item.TrangThaiHoanTien)) return false;
        } else if (item.TrangThaiHoanTien !== refundFilter) {
          return false;
        }
      }

      if (!keyword) return true;

      const maPhieu = String(item.MaPhieuDoiTra || '');
      const maDon = String(item.MaDonHang || '');
      const codeDon = String(item.CodeDonHang || '').toLowerCase();
      const tenSp = String(item.TenSanPham || '').toLowerCase();
      const tenKh = String(item.TenKhachHang || item.TaiKhoan || '').toLowerCase();
      const email = String(item.Email || '').toLowerCase();
      const sdt = String(item.SoDienThoai || '').toLowerCase();
      const lyDo = String(item.LyDo || '').toLowerCase();
      const maGiaoDich = String(item.MaGiaoDichHoanTien || '').toLowerCase();
      const kenhHoan = String(item.PhuongThucHoanTien || item.KenhHoanTien || '').toLowerCase();
      const pttt = String(item.PhuongThucThanhToan || '').toLowerCase();
      const bankInfo = `${item.TenNganHang || ''} ${item.SoTaiKhoan || ''} ${item.ChuTaiKhoan || ''}`.toLowerCase();

      return (
        maPhieu.includes(keyword) ||
        maDon.includes(keyword) ||
        codeDon.includes(keyword) ||
        tenSp.includes(keyword) ||
        tenKh.includes(keyword) ||
        email.includes(keyword) ||
        sdt.includes(keyword) ||
        lyDo.includes(keyword) ||
        maGiaoDich.includes(keyword) ||
        kenhHoan.includes(keyword) ||
        pttt.includes(keyword) ||
        bankInfo.includes(keyword)
      );
    });
  }, [returnsList, refundFilter, searchQuery]);

  // Reset về trang 1 khi đổi bộ lọc hoặc từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [refundFilter, searchQuery]);

  const totalPages = Math.ceil(filteredReturns.length / ITEMS_PER_PAGE) || 1;
  const paginatedReturns = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredReturns.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredReturns, currentPage]);

  // GIAI ĐOẠN 1: Mở modal duyệt yêu cầu
  const handleOpenStage1Modal = (item) => {
    setStage1ModalItem(item);
  };

  // GIAI ĐOẠN 1: Thực thi Duyệt yêu cầu hoàn tiền (ChoDuyet -> DangHoanTien)
  const handleConfirmStage1 = async () => {
    if (!stage1ModalItem) return;
    const returnId = stage1ModalItem.MaPhieuDoiTra;

    setStage1Submitting(true);
    try {
      const res = await api.post(`/admin/returns/${returnId}/refund`, {
        action: 'initiate',
      });
      const updated = res.data?.data;

      setReturnsList((prev) =>
        prev.map((row) => {
          if (row.MaPhieuDoiTra !== returnId) return row;
          return {
            ...row,
            ...(updated || {}),
            TrangThaiHoanTien: 'DangHoanTien',
            PhuongThucHoanTien: updated?.PhuongThucHoanTien || row.PhuongThucHoanTien,
            KenhHoanTien: updated?.KenhHoanTien || row.KenhHoanTien,
          };
        })
      );

      toast.success('Đã duyệt yêu cầu hoàn tiền', {
        id: `stage1-ok-${returnId}`,
      });

      setStage1ModalItem(null);
      fetchPassedReturns({ silent: true });
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể duyệt yêu cầu hoàn tiền cho phiếu này';
      toast.error(msg, { id: `stage1-err-${returnId}` });
    } finally {
      setStage1Submitting(false);
    }
  };

  // GIAI ĐOẠN 2: Mở modal nhập mã giao dịch đối soát & tải ảnh biên lai
  const handleOpenStage2Modal = (item) => {
    if (receiptRef.current?.previewUrl) {
      URL.revokeObjectURL(receiptRef.current.previewUrl);
    }
    setReceiptImage(null);
    if (receiptInputRef.current) receiptInputRef.current.value = '';
    setStage2ModalItem(item);
    setStage2Form({
      maGiaoDich: item.MaGiaoDichHoanTien || '',
      ghiChu: item.GhiChuHoanTien || '',
    });
  };

  const handleCloseStage2Modal = () => {
    if (stage2Submitting) return;
    if (receiptRef.current?.previewUrl) {
      URL.revokeObjectURL(receiptRef.current.previewUrl);
    }
    setReceiptImage(null);
    if (receiptInputRef.current) receiptInputRef.current.value = '';
    setStage2ModalItem(null);
  };

  const handleReceiptSelected = (file) => {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      toast.error(`File "${file.name}" không phải định dạng ảnh hợp lệ.`);
      return;
    }
    if (file.size > MAX_RECEIPT_SIZE_BYTES) {
      toast.error(`Ảnh "${file.name}" vượt quá giới hạn 10MB.`);
      return;
    }
    if (receiptImage?.previewUrl) {
      URL.revokeObjectURL(receiptImage.previewUrl);
    }
    setReceiptImage({
      file,
      previewUrl: URL.createObjectURL(file),
      name: file.name,
      size: file.size,
    });
    if (receiptInputRef.current) receiptInputRef.current.value = '';
  };

  const handleRemoveReceipt = () => {
    if (receiptImage?.previewUrl) {
      URL.revokeObjectURL(receiptImage.previewUrl);
    }
    setReceiptImage(null);
    if (receiptInputRef.current) receiptInputRef.current.value = '';
  };

  // GIAI ĐOẠN 2: Thực thi Xác nhận đã chuyển tiền + tải ảnh biên lai (DangHoanTien -> DaHoanTien)
  const handleConfirmStage2 = async () => {
    if (!stage2ModalItem) return;
    const returnId = stage2ModalItem.MaPhieuDoiTra;
    const isCancelOnline = isCancelOnlineRefund(stage2ModalItem);

    const cleanRef = stage2Form.maGiaoDich.trim();
    if (!cleanRef) {
      toast.error('Vui lòng nhập Mã giao dịch hoàn tiền hoặc Mã tham chiếu ngân hàng thực tế');
      return;
    }

    if (isCancelOnline && !receiptImage?.file && !stage2ModalItem.AnhBienLaiHoanTien) {
      toast.error('Vui lòng tải lên ảnh biên lai chuyển khoản hoàn tiền để xác nhận hoàn tất');
      return;
    }

    setStage2Submitting(true);
    try {
      let res;
      if (receiptImage?.file) {
        const formData = new FormData();
        formData.append('action', 'confirm');
        formData.append('maGiaoDich', cleanRef);
        formData.append('ghiChu', stage2Form.ghiChu.trim());
        formData.append('anhBienLaiHoanTien', receiptImage.file);

        res = await api.post(`/admin/returns/${returnId}/refund`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 30000,
        });
      } else {
        res = await api.post(`/admin/returns/${returnId}/refund`, {
          action: 'confirm',
          maGiaoDich: cleanRef,
          ghiChu: stage2Form.ghiChu.trim(),
        });
      }
      const updated = res.data?.data;

      setReturnsList((prev) =>
        prev.map((row) => {
          if (row.MaPhieuDoiTra !== returnId) return row;
          return {
            ...row,
            ...(updated || {}),
            TrangThaiHoanTien: 'DaHoanTien',
            TrangThaiDonHang:
              updated?.TrangThaiDonHang ||
              (isCancelOnline ? row.TrangThaiDonHang : 'DaHoanTien'),
            MaGiaoDichHoanTien: cleanRef,
            GhiChuHoanTien: stage2Form.ghiChu.trim(),
            AnhBienLaiHoanTien: updated?.AnhBienLaiHoanTien || row.AnhBienLaiHoanTien || null,
            NgayHoanTien: new Date().toISOString(),
          };
        })
      );

      toast.success(
        isCancelOnline
          ? 'Đã xác nhận chuyển khoản hoàn tiền hủy đơn Online & lưu biên lai thành công'
          : 'Xác nhận đã chuyển tiền thành công',
        { id: `stage2-ok-${returnId}` }
      );

      if (receiptRef.current?.previewUrl) {
        URL.revokeObjectURL(receiptRef.current.previewUrl);
      }
      setReceiptImage(null);
      setStage2ModalItem(null);
      fetchPassedReturns({ silent: true });
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể xác nhận hoàn tiền cho phiếu này';
      toast.error(msg, { id: `stage2-err-${returnId}` });
    } finally {
      setStage2Submitting(false);
    }
  };

  const handleOpenLightbox = (images, initialIndex = 0) => {
    if (!images || images.length === 0) return;
    setLightboxImages(images);
    setLightboxIndex(initialIndex);
    setLightboxOpen(true);
  };

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Top Header & Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <Banknote className="w-6 h-6 text-brand-600 shrink-0" aria-hidden="true" />
            <span>Hoàn tiền hủy đơn Online</span>
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            Phê duyệt &amp; đối soát hoàn tiền cho các đơn hàng thanh toán Online (VNPay/ZaloPay) bị khách hủy: kiểm tra ngân hàng/VietQR, chuyển khoản &amp; tải ảnh biên lai xác nhận.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => fetchPassedReturns({ silent: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            title="Tải lại danh sách hoàn tiền"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                loading || refreshing ? 'animate-spin text-brand-600' : ''
              }`}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* ── 4 KPI Summary Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Tổng yêu cầu hoàn tiền */}
        <button
          type="button"
          onClick={() => setRefundFilter('ALL')}
          className={`text-left bg-surface-card rounded-2xl p-5 border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
            refundFilter === 'ALL'
              ? 'border-brand-600 ring-2 ring-brand-600/15'
              : 'border-line hover:border-line-strong'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink-muted">
              Tổng yêu cầu hoàn tiền
            </p>
            <p className="font-display text-2xl font-bold text-ink tabular-nums mt-1">
              {metrics.total}
            </p>
            <span className="text-xs text-ink-subtle mt-0.5 block truncate">
              Đơn hủy thanh toán VNPay / ZaloPay
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-brand-50 flex items-center justify-center text-brand-600 shrink-0">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        {/* Card 2: Chờ duyệt lệnh */}
        <button
          type="button"
          onClick={() => setRefundFilter('ChoDuyet')}
          className={`text-left bg-surface-card rounded-2xl p-5 border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
            refundFilter === 'ChoDuyet'
              ? 'border-status-warning ring-2 ring-status-warning/20'
              : 'border-line hover:border-status-warning-border'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-status-warning-text">
              Chờ duyệt lệnh
            </p>
            <p className="font-display text-2xl font-bold text-status-warning-strong tabular-nums mt-1">
              {metrics.pendingCount}
            </p>
            <span className="text-xs text-status-warning-text font-semibold tabular-nums mt-0.5 block truncate">
              Cần duyệt: {formatCurrency(metrics.pendingAmount)}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-warning-bg flex items-center justify-center text-status-warning-strong shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        {/* Card 3: Đang hoàn tiền */}
        <button
          type="button"
          onClick={() => setRefundFilter('DangHoanTien')}
          className={`text-left bg-surface-card rounded-2xl p-5 border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
            refundFilter === 'DangHoanTien'
              ? 'border-status-info ring-2 ring-status-info/20'
              : 'border-line hover:border-status-info-border'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-status-info-text">
              Đang hoàn tiền
            </p>
            <p className="font-display text-2xl font-bold text-status-info-strong tabular-nums mt-1">
              {metrics.processingCount}
            </p>
            <span className="text-xs text-status-info-text font-semibold tabular-nums mt-0.5 block truncate">
              Chờ CK: {formatCurrency(metrics.processingAmount)}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-info-bg flex items-center justify-center text-status-info-strong shrink-0">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        {/* Card 4: Đã hoàn tất */}
        <button
          type="button"
          onClick={() => setRefundFilter('DaHoanTien')}
          className={`text-left bg-surface-card rounded-2xl p-5 border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
            refundFilter === 'DaHoanTien'
              ? 'border-status-success ring-2 ring-status-success/20'
              : 'border-line hover:border-status-success-border'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-status-success-text">
              Đã hoàn tiền
            </p>
            <p className="font-display text-2xl font-bold text-status-success-strong tabular-nums mt-1">
              {metrics.refundedCount}
            </p>
            <span className="text-xs text-status-success-text font-semibold tabular-nums mt-0.5 block truncate">
              Đã hoàn: {formatCurrency(metrics.refundedAmount)}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-success-bg flex items-center justify-center text-status-success-strong shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>
      </div>

      {/* ── Filter Tabs & Search Bar ── */}
      <div className="bg-surface-card border border-line rounded-2xl p-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {REFUND_TABS.map((tab) => {
              const active = refundFilter === tab.id;
              const count =
                tab.id === 'ALL'
                  ? metrics.total
                  : tab.id === 'ChoDuyet'
                  ? metrics.pendingCount
                  : tab.id === 'DangHoanTien'
                  ? metrics.processingCount
                  : metrics.refundedCount;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRefundFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-brand-700 text-white'
                      : 'bg-surface-subtle text-ink-secondary hover:bg-surface-hover hover:text-ink'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-surface-card text-ink-secondary'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-96">
            <Search
              className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã đơn, STK, ngân hàng, mã GD, khách hàng..."
              className="w-full pl-9 pr-9 py-2 bg-surface-subtle border border-line rounded-xl text-xs sm:text-sm text-ink placeholder-ink-subtle focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Main Content List ── */}
      {loading ? (
        <div className="bg-surface-card rounded-2xl border border-line p-12 text-center">
          <Loader2 className="w-8 h-8 text-brand-600 animate-spin mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink-secondary">
            Đang tải danh sách yêu cầu hoàn tiền hủy đơn Online...
          </p>
        </div>
      ) : error ? (
        <div className="bg-surface-card rounded-2xl border border-status-danger-border p-10 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
          <p className="text-ink font-semibold">{error}</p>
          <button
            type="button"
            onClick={() => fetchPassedReturns()}
            className="px-4 py-2 bg-surface-subtle hover:bg-surface-hover text-ink-secondary rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : filteredReturns.length === 0 ? (
        <div className="bg-surface-card rounded-2xl border border-line p-14 text-center">
          <div className="w-14 h-14 rounded-2xl bg-surface-subtle text-ink-subtle flex items-center justify-center mx-auto mb-3">
            <RotateCcw className="w-7 h-7" aria-hidden="true" />
          </div>
          <h3 className="font-display text-base font-bold text-ink">
            Không tìm thấy yêu cầu hoàn tiền hủy đơn Online phù hợp
          </h3>
          {(searchQuery || refundFilter !== 'ALL') && (
            <div className="mt-2 space-y-3">
              <p className="text-xs text-ink-muted">
                Không tìm thấy yêu cầu hoàn tiền khớp với bộ lọc hiện tại.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setRefundFilter('ALL');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink-secondary text-xs font-semibold transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Đặt lại bộ lọc</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-4">
            {paginatedReturns.map((item) => {
            const isPendingApproval = isPendingRefundStatus(item.TrangThaiHoanTien);
            const isProcessingRefund = item.TrangThaiHoanTien === 'DangHoanTien';
            const isRefunded = item.TrangThaiHoanTien === 'DaHoanTien';
            const refundAmount = Number(item.SoTienHoan ?? item.TongTien) || 0;
            const hasCustomerBankInfo = Boolean(
              item.TenNganHang || item.SoTaiKhoan || item.ChuTaiKhoan || item.AnhQRHoanTien
            );

            const channel = resolveChannelInfo(item);
            const ChannelIcon = channel.icon;

            const orderCode =
              item.CodeDonHang ||
              formatOrderCode(item.MaDonHang, item.donhang?.NgayMuaHang || item.NgayTao);
            const productImg = item.AnhSanPham || item.sanpham?.Anh;
            const dungLuong =
              item.DungLuong && String(item.DungLuong).trim()
                ? String(item.DungLuong).trim()
                : '';
            const mauSac =
              item.MauSac && String(item.MauSac).trim()
                ? String(item.MauSac).trim()
                : '';
            const orderNote =
              item.GhiChu && String(item.GhiChu).trim()
                ? String(item.GhiChu).trim()
                : item.donhang?.GhiChu && String(item.donhang.GhiChu).trim()
                ? String(item.donhang.GhiChu).trim()
                : '';

            return (
              <article
                key={item.MaPhieuDoiTra}
                className={`bg-surface-card rounded-2xl border overflow-hidden ${
                  isPendingApproval
                    ? 'border-status-warning-border'
                    : isProcessingRefund
                    ? 'border-status-info-border'
                    : 'border-line'
                }`}
              >
                {/* ── Card Header ── */}
                <div className="px-5 py-3.5 bg-surface-subtle/75 border-b border-line flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold tabular-nums bg-ink text-white">
                      Phiếu #{String(item.MaPhieuDoiTra).padStart(4, '0')}
                    </span>
                    <span className="text-xs font-semibold text-ink-secondary">
                      Đơn hàng:{' '}
                      <strong className="text-brand-700 font-mono tabular-nums">{orderCode}</strong>
                    </span>
                    <span className="text-xs text-ink-subtle hidden sm:inline" aria-hidden="true">•</span>
                    <div className="flex items-center gap-1 text-xs text-ink-muted tabular-nums">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{formatDateTime(item.NgayTao)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-danger-bg text-status-danger-text border border-status-danger-border">
                      <Ban className="w-3.5 h-3.5 text-status-danger" aria-hidden="true" />
                      <span>Hoàn tiền hủy đơn Online (VNPay/ZaloPay)</span>
                    </span>

                    {/* Badge Trạng thái 2 giai đoạn */}
                    {isPendingApproval ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                        <Clock className="w-3.5 h-3.5 text-status-warning-strong" aria-hidden="true" />
                        <span>Chờ duyệt hoàn tiền</span>
                      </span>
                    ) : isProcessingRefund ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-info-bg text-status-info-text border border-status-info-border">
                        <RefreshCw className="w-3.5 h-3.5 text-status-info-strong" aria-hidden="true" />
                        <span>Đang hoàn tiền (Chờ đối soát)</span>
                      </span>
                    ) : isRefunded ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
                        <CheckCircle2 className="w-3.5 h-3.5 text-status-success-strong" aria-hidden="true" />
                        <span>Đã hoàn tiền thành công</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-subtle text-ink-secondary border border-line">
                        {item.TrangThaiHoanTien}
                      </span>
                    )}
                  </div>
                </div>

                {/* ── Card Body ── */}
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Cột trái: Sản phẩm, Khách hàng, Số tiền hoàn & Thông tin ngân hàng/VietQR (5 cols) */}
                    <div className="lg:col-span-5 space-y-3.5 border-b lg:border-b-0 lg:border-r border-line pb-4 lg:pb-0 lg:pr-5">
                      {/* Sản phẩm (flat tonal surface, no nested card border) */}
                      <div className="flex items-start gap-3.5 bg-surface-subtle/75 p-3 rounded-xl">
                        <div className="w-16 h-16 rounded-lg bg-surface-card overflow-hidden shrink-0 flex items-center justify-center p-1">
                          {productImg ? (
                            <img
                              src={formatImageUrl(productImg)}
                              alt={item.TenSanPham}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Smartphone className="w-8 h-8 text-ink-subtle" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-bold text-ink leading-snug truncate">
                            {item.TenSanPham || `Sản phẩm #${item.MaSanPham}`}
                          </h4>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-brand-50 text-brand-800">
                              {`Màu: ${mauSac || 'N/A'} | Dung lượng: ${dungLuong || 'N/A'}`}
                            </span>
                            <span className="text-xs font-semibold text-ink-secondary tabular-nums">
                              SL: {item.SoLuong || 1}
                            </span>
                          </div>
                          <p className="text-xs text-ink-muted mt-1 truncate">
                            Ghi chú đơn:{' '}
                            <span className={orderNote ? 'text-ink-secondary' : 'italic text-ink-subtle'}>
                              {orderNote || 'Không có'}
                            </span>
                          </p>
                        </div>
                      </div>

                      {/* Số tiền hoàn (flat tonal strip) */}
                      <div className="px-3.5 py-3 rounded-xl bg-status-success-bg/85 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-status-success-text flex items-center gap-1.5">
                          <Banknote className="w-4 h-4 text-status-success-strong shrink-0" aria-hidden="true" />
                          <span>Số tiền cần hoàn trả</span>
                        </span>
                        <span className="font-display text-base font-bold text-status-success-text tabular-nums text-right">
                          {formatCurrency(refundAmount)}
                        </span>
                      </div>

                      {/* Chi tiết khách hàng */}
                      <div className="space-y-1.5 text-xs text-ink-muted px-1">
                        <div className="flex items-center gap-2">
                          <User className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                          <span className="font-semibold text-ink">
                            {item.TenKhachHang || item.TaiKhoan || 'Khách hàng'}
                          </span>
                        </div>
                        {item.SoDienThoai && (
                          <div className="flex items-center gap-2">
                            <Phone className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                            <span className="font-mono tabular-nums text-ink-secondary">{item.SoDienThoai}</span>
                          </div>
                        )}
                      </div>

                      {/* Thông tin ngân hàng / VietQR nhận hoàn tiền của khách (flat tonal block) */}
                      {hasCustomerBankInfo && (
                        <div className="p-3.5 rounded-xl bg-brand-50/75 space-y-2.5 text-xs">
                          <div className="flex items-center gap-1.5 font-bold text-brand-800">
                            <Landmark className="w-3.5 h-3.5 text-brand-600 shrink-0" aria-hidden="true" />
                            <span>Thông tin nhận tiền hoàn của khách</span>
                          </div>

                          {(item.TenNganHang || item.SoTaiKhoan || item.ChuTaiKhoan) && (
                            <dl className="divide-y divide-brand-200/60 bg-surface-card/90 px-3 py-1 rounded-lg">
                              {item.TenNganHang && (
                                <div className="flex justify-between gap-2 py-1.5">
                                  <dt className="text-ink-muted">Ngân hàng</dt>
                                  <dd className="font-bold text-ink text-right">{item.TenNganHang}</dd>
                                </div>
                              )}
                              {item.SoTaiKhoan && (
                                <div className="flex items-center justify-between gap-2 py-1.5">
                                  <dt className="text-ink-muted">Số TK</dt>
                                  <dd className="flex items-center gap-1.5">
                                    <span className="font-mono font-bold tabular-nums text-brand-800">
                                      {item.SoTaiKhoan}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyCode(item.SoTaiKhoan)}
                                      className="p-1 rounded bg-surface-subtle hover:bg-surface-hover text-ink-secondary cursor-pointer transition-colors"
                                      title="Sao chép số tài khoản"
                                      aria-label="Sao chép số tài khoản"
                                    >
                                      {copiedCode === item.SoTaiKhoan ? (
                                        <Check className="w-3 h-3 text-status-success-strong" aria-hidden="true" />
                                      ) : (
                                        <Copy className="w-3 h-3" aria-hidden="true" />
                                      )}
                                    </button>
                                  </dd>
                                </div>
                              )}
                              {item.ChuTaiKhoan && (
                                <div className="flex justify-between gap-2 py-1.5">
                                  <dt className="text-ink-muted">Chủ TK</dt>
                                  <dd className="font-bold text-ink uppercase text-right">{item.ChuTaiKhoan}</dd>
                                </div>
                              )}
                            </dl>
                          )}

                          {item.AnhQRHoanTien && (
                            <button
                              type="button"
                              onClick={() => handleOpenLightbox([item.AnhQRHoanTien], 0)}
                              className="w-full flex items-center gap-3 p-2 rounded-xl bg-surface-card hover:bg-brand-50/70 transition-colors text-left cursor-pointer group"
                              title="Bấm để phóng to ảnh mã VietQR nhận hoàn tiền"
                            >
                              <div className="w-12 h-12 rounded-lg bg-surface-subtle overflow-hidden shrink-0 p-1 flex items-center justify-center">
                                <img
                                  src={formatImageUrl(item.AnhQRHoanTien)}
                                  alt="Mã VietQR nhận hoàn tiền"
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-brand-700 group-hover:text-brand-800">
                                  Mã VietQR nhận hoàn tiền
                                </p>
                                <p className="text-[11px] text-ink-muted">
                                  Bấm để phóng to &amp; quét chuyển khoản
                                </p>
                              </div>
                              <ZoomIn className="w-4 h-4 text-brand-600 shrink-0 mr-1" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Cột phải: Kênh hoàn tiền, Tiến độ đối soát, Lý do & Ghi chú nghiệp vụ (7 cols) */}
                    <div className="lg:col-span-7 space-y-4">
                      {/* ── Kênh Hoàn Tiền & Tiến Độ Đối Soát (flat tonal surface) ── */}
                      <div
                        className={`p-4 rounded-xl space-y-3 ${
                          isPendingApproval
                            ? 'bg-status-warning-bg/70'
                            : isProcessingRefund
                            ? 'bg-status-info-bg/70'
                            : 'bg-surface-subtle/75'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-ink">
                          <ChannelIcon className="w-4 h-4 text-status-danger shrink-0" aria-hidden="true" />
                          <span>Kênh hoàn tiền:</span>
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${channel.channelBadgeClass}`}>
                            {channel.label}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-brand-50 text-brand-700 border border-brand-200">
                            Cổng gốc: {item.PhuongThucThanhToan || channel.gatewayName}
                          </span>
                        </div>

                        {/* Tình trạng đối soát cụ thể theo từng giai đoạn */}
                        {isProcessingRefund ? (
                          <div className="pt-3 border-t border-status-info-border/70 text-xs text-status-info-text space-y-1">
                            <div className="flex items-center gap-2 font-bold">
                              <RefreshCw className="w-3.5 h-3.5 text-status-info-strong shrink-0" aria-hidden="true" />
                              <span>Lệnh hoàn tiền đã được duyệt — Chờ chuyển khoản &amp; tải biên lai</span>
                            </div>
                            <p className="text-xs text-ink-secondary leading-relaxed">
                              {channel.guideNote}
                            </p>
                          </div>
                        ) : isRefunded ? (
                          <div className="pt-3 border-t border-line space-y-2.5 text-xs">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5 font-bold text-status-success-text">
                                <CheckCircle2 className="w-4 h-4 text-status-success-strong shrink-0" aria-hidden="true" />
                                <span>Đã đối soát &amp; chuyển tiền hoàn tất</span>
                              </div>
                              {item.NgayHoanTien && (
                                <span className="text-xs text-ink-muted tabular-nums">
                                  Lúc: {formatDateTime(item.NgayHoanTien)}
                                </span>
                              )}
                            </div>

                            {/* Mã giao dịch hoàn tiền thực tế */}
                            <div className="flex items-center gap-2 bg-surface-card px-3 py-2 rounded-lg">
                              <span className="text-xs font-medium text-ink-muted">Mã GD / Tham chiếu:</span>
                              <span className="font-mono font-bold text-status-success-text text-xs sm:text-sm tabular-nums">
                                {item.MaGiaoDichHoanTien || 'REF-HETHONG-DONE'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyCode(item.MaGiaoDichHoanTien || 'REF-HETHONG-DONE')}
                                className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md bg-surface-subtle hover:bg-surface-hover text-ink-secondary text-[11px] font-semibold transition-colors cursor-pointer"
                                title="Sao chép mã giao dịch"
                              >
                                {copiedCode === (item.MaGiaoDichHoanTien || 'REF-HETHONG-DONE') ? (
                                  <>
                                    <Check className="w-3 h-3 text-status-success-strong" aria-hidden="true" />
                                    <span className="text-status-success-text">Đã chép</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" aria-hidden="true" />
                                    <span>Chép mã</span>
                                  </>
                                )}
                              </button>
                            </div>

                            {item.AnhBienLaiHoanTien && (
                              <div className="flex items-center justify-between gap-2 bg-surface-card px-3 py-2 rounded-lg">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <img
                                    src={formatImageUrl(item.AnhBienLaiHoanTien)}
                                    alt="Biên lai chuyển khoản hoàn tiền"
                                    className="w-10 h-10 rounded-lg object-cover shrink-0 bg-surface-subtle"
                                  />
                                  <span className="text-xs font-semibold text-ink truncate">
                                    Biên lai chuyển khoản xác nhận hoàn tất
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleOpenLightbox([item.AnhBienLaiHoanTien], 0)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-status-success-bg hover:bg-status-success-border/40 text-status-success-text text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                                >
                                  <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Xem biên lai</span>
                                </button>
                              </div>
                            )}

                            {item.GhiChuHoanTien && (
                              <p className="text-xs text-ink-secondary italic">
                                Ghi chú đối soát: {item.GhiChuHoanTien}
                              </p>
                            )}
                          </div>
                        ) : null}
                      </div>

                      {/* Lý do hủy đơn của khách hàng */}
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary mb-1.5">
                          <MessageSquareQuote className="w-3.5 h-3.5 text-brand-600 shrink-0" aria-hidden="true" />
                          <span>Lý do hủy đơn của khách hàng</span>
                        </div>
                        <div className="px-3.5 py-2.5 rounded-xl bg-surface-subtle/75 text-xs sm:text-sm text-ink leading-relaxed italic">
                          &ldquo;{item.LyDo || 'Không có mô tả chi tiết'}&rdquo;
                        </div>
                      </div>

                      <div className="px-3.5 py-3 rounded-xl bg-status-danger-bg/65 text-xs text-status-danger-text flex items-start gap-2.5">
                        <ShieldCheck className="w-4 h-4 text-status-danger shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                          <p className="font-bold">Đơn hủy Online ở trạng thái Chờ xác nhận</p>
                          <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed">
                            Đơn hàng chưa xuất kho; tồn kho biến thể và voucher đã được hệ thống tự động hoàn lại. Admin chỉ cần kiểm tra thông tin ngân hàng / VietQR, chuyển khoản hoàn tiền và tải ảnh biên lai xác nhận.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ── Card Footer & Action Buttons ── */}
                  <div className="pt-3.5 border-t border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-ink-muted flex items-center gap-2">
                      <span>Trạng thái đơn hàng:</span>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-surface-subtle text-ink-secondary font-semibold">
                        {item.TrangThaiDonHang || 'DaHuy'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* NÚT GIAI ĐOẠN 1: ChoDuyet -> DangHoanTien */}
                      {isPendingApproval && (
                        <button
                          type="button"
                          onClick={() => handleOpenStage1Modal(item)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent-600 hover:bg-accent-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                        >
                          <FileCheck className="w-4 h-4" aria-hidden="true" />
                          <span>Duyệt yêu cầu hoàn tiền</span>
                        </button>
                      )}

                      {/* NÚT GIAI ĐOẠN 2: DangHoanTien -> DaHoanTien */}
                      {isProcessingRefund && (
                        <button
                          type="button"
                          onClick={() => handleOpenStage2Modal(item)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-status-success-strong hover:bg-status-success-text text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>Xác nhận đã chuyển tiền</span>
                        </button>
                      )}

                      {/* TRẠNG THÁI HOÀN TẤT */}
                      {isRefunded && (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-status-success-bg text-status-success-text text-xs font-semibold">
                          <CheckCircle2 className="w-4 h-4 text-status-success-strong" aria-hidden="true" />
                          <span>Đã hoàn tất hoàn tiền</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
          </div>
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredReturns.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            className="rounded-2xl border border-line"
          />
        </div>
      )}

      {/* ── MODAL GIAI ĐOẠN 1: DUYỆT YÊU CẦU HOÀN TIỀN & TẠO LỆNH ── */}
      {stage1ModalItem &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget && !stage1Submitting) {
                setStage1ModalItem(null);
              }
            }}
            className="fixed inset-0 z-50 bg-ink/55 flex items-center justify-center p-4 animate-backdrop-in"
          >
            <div className="bg-surface-card rounded-2xl max-w-lg w-full shadow-modal overflow-hidden animate-modal-in">
              {/* Modal Header */}
              <div className="px-6 py-4 bg-surface-subtle/75 border-b border-line flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-status-warning-bg text-status-warning-strong flex items-center justify-center shrink-0">
                    <FileCheck className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-bold text-ink">
                    Duyệt Yêu Cầu Hoàn Tiền
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setStage1ModalItem(null)}
                  disabled={stage1Submitting}
                  className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer"
                  aria-label="Đóng hộp thoại"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-4">
                <dl className="px-4 py-1.5 rounded-xl bg-surface-subtle/75 divide-y divide-line text-xs">
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-ink-muted">Loại yêu cầu</dt>
                    <dd className="font-semibold text-status-danger-text text-right">
                      Hoàn tiền hủy đơn Online (VNPay/ZaloPay)
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-ink-muted">Mã phiếu</dt>
                    <dd className="font-mono font-bold text-ink tabular-nums">
                      #{String(stage1ModalItem.MaPhieuDoiTra).padStart(4, '0')}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-ink-muted">Mã đơn hàng</dt>
                    <dd className="font-mono font-bold text-brand-700 tabular-nums">
                      {stage1ModalItem.CodeDonHang || `#${stage1ModalItem.MaDonHang}`}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-ink-muted">Khách hàng</dt>
                    <dd className="font-semibold text-ink text-right">
                      {stage1ModalItem.TenKhachHang || stage1ModalItem.TaiKhoan}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-ink-muted">Sản phẩm</dt>
                    <dd className="font-semibold text-ink truncate max-w-[260px]">
                      {stage1ModalItem.TenSanPham}
                    </dd>
                  </div>
                </dl>

                {/* Số tiền hoàn & Kênh thanh toán */}
                <div className="p-4 rounded-xl bg-status-warning-bg/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-status-warning-text">
                      Số tiền cần hoàn trả
                    </span>
                    <span className="font-display text-lg font-bold text-ink tabular-nums">
                      {formatCurrency(stage1ModalItem.SoTienHoan ?? stage1ModalItem.TongTien)}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-status-warning-border/70 flex items-center justify-between gap-2 text-xs">
                    <span className="text-ink-secondary">Kênh hoàn tiền dự kiến</span>
                    <span className="font-semibold text-ink text-right">
                      {resolveChannelInfo(stage1ModalItem).label}
                    </span>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 bg-surface-subtle/75 border-t border-line flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setStage1ModalItem(null)}
                  disabled={stage1Submitting}
                  className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-hover text-xs font-semibold transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  onClick={handleConfirmStage1}
                  disabled={stage1Submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent-600 hover:bg-accent-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {stage1Submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Đang tạo lệnh...</span>
                    </>
                  ) : (
                    <>
                      <FileCheck className="w-4 h-4" aria-hidden="true" />
                      <span>Xác nhận Duyệt yêu cầu hoàn tiền</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ── MODAL GIAI ĐOẠN 2: NHẬP MÃ GIAO DỊCH ĐỐI SOÁT, TẢI BIÊN LAI & XÁC NHẬN ĐÃ CHUYỂN TIỀN ── */}
      {stage2ModalItem &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                handleCloseStage2Modal();
              }
            }}
            className="fixed inset-0 z-50 bg-ink/55 flex items-center justify-center p-4 animate-backdrop-in"
          >
            <div className="bg-surface-card rounded-2xl max-w-xl w-full shadow-modal overflow-hidden max-h-[92vh] flex flex-col animate-modal-in">
              {/* Modal Header */}
              <div className="px-6 py-4 bg-surface-subtle/75 border-b border-line flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-status-success-bg text-status-success-strong flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-ink">
                      Xác Nhận Đã Chuyển Tiền &amp; Tải Biên Lai
                    </h3>
                    {isCancelOnlineRefund(stage2ModalItem) && (
                      <span className="text-xs font-semibold text-status-danger-text">
                        Hoàn tiền hủy đơn Online ({stage2ModalItem.PhuongThucThanhToan || 'VNPay/ZaloPay'})
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseStage2Modal}
                  disabled={stage2Submitting}
                  className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer"
                  aria-label="Đóng hộp thoại"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-4 overflow-y-auto">
                {/* Tóm tắt phiếu & Số tiền (flat tonal pair) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-surface-subtle/75 space-y-1">
                    <span className="text-ink-muted block">Đơn hàng / Phiếu</span>
                    <span className="font-mono font-bold text-ink tabular-nums block truncate">
                      {stage2ModalItem.CodeDonHang || `#${stage2ModalItem.MaDonHang}`} (Phiếu #{String(stage2ModalItem.MaPhieuDoiTra).padStart(4, '0')})
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-status-success-bg/85 space-y-1">
                    <span className="text-status-success-text block font-semibold">Số tiền cần chuyển</span>
                    <span className="font-display text-base font-bold text-status-success-text tabular-nums block">
                      {formatCurrency(stage2ModalItem.SoTienHoan ?? stage2ModalItem.TongTien)}
                    </span>
                  </div>
                </div>

                {/* Thông tin tài khoản ngân hàng của khách (nếu khách đã cung cấp) */}
                {(stage2ModalItem.TenNganHang || stage2ModalItem.SoTaiKhoan || stage2ModalItem.ChuTaiKhoan) && (
                  <div className="p-4 rounded-xl bg-brand-50/75 space-y-2.5 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-brand-800">
                      <Landmark className="w-4 h-4 text-brand-600 shrink-0" aria-hidden="true" />
                      <span>Thông tin tài khoản ngân hàng nhận tiền của khách</span>
                    </div>
                    <dl className="bg-surface-card rounded-lg px-3 py-1 divide-y divide-line">
                      {stage2ModalItem.TenNganHang && (
                        <div className="flex justify-between gap-2 py-1.5">
                          <dt className="text-ink-muted">Ngân hàng</dt>
                          <dd className="font-bold text-ink">{stage2ModalItem.TenNganHang}</dd>
                        </div>
                      )}
                      {stage2ModalItem.SoTaiKhoan && (
                        <div className="flex items-center justify-between gap-2 py-1.5">
                          <dt className="text-ink-muted">Số tài khoản</dt>
                          <dd className="flex items-center gap-1.5">
                            <span className="font-mono font-bold tabular-nums text-brand-800 text-sm">
                              {stage2ModalItem.SoTaiKhoan}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyCode(stage2ModalItem.SoTaiKhoan)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-subtle hover:bg-surface-hover text-ink-secondary text-[11px] font-semibold cursor-pointer transition-colors"
                            >
                              {copiedCode === stage2ModalItem.SoTaiKhoan ? (
                                <Check className="w-3 h-3 text-status-success-strong" aria-hidden="true" />
                              ) : (
                                <Copy className="w-3 h-3" aria-hidden="true" />
                              )}
                              <span>Chép</span>
                            </button>
                          </dd>
                        </div>
                      )}
                      {stage2ModalItem.ChuTaiKhoan && (
                        <div className="flex justify-between gap-2 py-1.5">
                          <dt className="text-ink-muted">Chủ tài khoản</dt>
                          <dd className="font-bold text-ink uppercase">{stage2ModalItem.ChuTaiKhoan}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                )}

                {/* Hiển thị trực tiếp Ảnh mã QR nhận hoàn tiền của khách */}
                {stage2ModalItem.AnhQRHoanTien ? (
                  <div className="p-4 rounded-xl bg-status-success-bg/70 flex flex-col sm:flex-row items-center gap-4">
                    <div className="relative group shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenLightbox([stage2ModalItem.AnhQRHoanTien], 0)}
                        className="w-36 h-36 sm:w-40 sm:h-40 rounded-xl bg-surface-card p-2 transition-colors flex items-center justify-center overflow-hidden cursor-pointer"
                        title="Bấm vào ảnh để phóng to mã QR"
                      >
                        <img
                          src={formatImageUrl(stage2ModalItem.AnhQRHoanTien)}
                          alt="Mã QR nhận hoàn tiền của khách"
                          className="w-full h-full object-contain"
                        />
                        <div className="absolute inset-0 bg-ink/45 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center text-white">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-ink/80 text-[11px] font-semibold">
                            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Phóng to</span>
                          </span>
                        </div>
                      </button>
                      <span className="text-[11px] text-center text-ink-muted block mt-1">
                        Bấm vào ảnh để phóng to
                      </span>
                    </div>

                    <div className="space-y-2 flex-1 text-center sm:text-left">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-card text-status-success-text text-xs font-bold">
                        <Landmark className="w-4 h-4 text-status-success-strong" aria-hidden="true" />
                        <span>Mã VietQR nhận hoàn tiền</span>
                      </div>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        Admin quét mã QR trên bằng ứng dụng ngân hàng để chuyển tiền hoàn trả{' '}
                        <strong className="text-status-success-text font-bold tabular-nums">
                          {formatCurrency(stage2ModalItem.SoTienHoan ?? stage2ModalItem.TongTien)}
                        </strong>{' '}
                        trực tiếp cho khách hàng.
                      </p>
                      <div className="pt-2 border-t border-status-success-border/60 text-xs text-ink-secondary space-y-0.5">
                        <div>
                          Khách hàng:{' '}
                          <strong className="text-ink font-semibold">
                            {stage2ModalItem.TenKhachHang || stage2ModalItem.TaiKhoan}
                          </strong>
                        </div>
                        {stage2ModalItem.SoDienThoai && (
                          <div>
                            SĐT:{' '}
                            <strong className="text-ink font-mono tabular-nums">
                              {stage2ModalItem.SoDienThoai}
                            </strong>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : !(stage2ModalItem.TenNganHang || stage2ModalItem.SoTaiKhoan) ? (
                  <div className="p-3.5 rounded-xl bg-status-warning-bg text-xs text-status-warning-text flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-status-warning-strong shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-0.5">
                      <div className="font-bold">Không tìm thấy thông tin ngân hàng / mã QR của khách</div>
                      <p className="text-ink-secondary text-xs leading-relaxed">
                        Vui lòng liên hệ trực tiếp khách hàng qua SĐT ({stage2ModalItem.SoDienThoai || 'N/A'}) để nhận thông tin số tài khoản trước khi chuyển tiền.
                      </p>
                    </div>
                  </div>
                ) : null}

                {/* Input: Mã giao dịch hoàn tiền / Mã tham chiếu ngân hàng */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="maGiaoDich"
                    className="text-xs font-semibold text-ink flex items-center gap-1"
                  >
                    <span>Mã giao dịch / Mã tham chiếu ngân hàng</span>
                    <span className="text-status-danger">*</span>
                  </label>

                  <input
                    id="maGiaoDich"
                    type="text"
                    value={stage2Form.maGiaoDich}
                    onChange={(e) =>
                      setStage2Form((prev) => ({ ...prev, maGiaoDich: e.target.value }))
                    }
                    placeholder="VD: FT261205123456 hoặc mã giao dịch trên biên lai"
                    className="w-full px-3.5 py-2.5 bg-surface-subtle border border-line-strong rounded-xl text-xs sm:text-sm font-mono text-ink placeholder-ink-subtle focus:bg-surface-card focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                    autoFocus
                  />
                </div>

                {/* Upload ảnh biên lai chuyển khoản hoàn tiền */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ink flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />
                    <span>Ảnh biên lai chuyển khoản xác nhận hoàn tất</span>
                    {isCancelOnlineRefund(stage2ModalItem) ? (
                      <span className="text-status-danger">*</span>
                    ) : (
                      <span className="text-ink-subtle font-normal">(tùy chọn)</span>
                    )}
                  </label>

                  {!receiptImage ? (
                    <div
                      onClick={() => !stage2Submitting && receiptInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!stage2Submitting && e.dataTransfer.files?.[0]) {
                          handleReceiptSelected(e.dataTransfer.files[0]);
                        }
                      }}
                      className="border-2 border-dashed border-line-strong hover:border-brand-600 bg-surface-subtle/60 hover:bg-brand-50/40 rounded-xl p-4 text-center cursor-pointer transition-colors"
                    >
                      <Upload className="w-6 h-6 text-brand-600 mx-auto mb-1.5" aria-hidden="true" />
                      <p className="text-xs font-semibold text-ink">
                        Bấm để chọn ảnh biên lai chuyển khoản hoặc kéo thả vào đây
                      </p>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Ảnh chụp màn hình chuyển khoản thành công (JPG, PNG, WEBP — tối đa 10MB)
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-status-success-bg/75">
                      <img
                        src={receiptImage.previewUrl}
                        alt="Xem trước ảnh biên lai"
                        className="w-16 h-16 rounded-lg object-cover bg-surface-card shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-ink truncate">{receiptImage.name}</p>
                        <p className="text-xs text-status-success-text tabular-nums mt-0.5">
                          {(receiptImage.size / (1024 * 1024)).toFixed(2)} MB · Sẵn sàng tải lên
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => !stage2Submitting && receiptInputRef.current?.click()}
                          disabled={stage2Submitting}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold text-brand-700 hover:bg-brand-50 cursor-pointer transition-colors"
                        >
                          Đổi ảnh
                        </button>
                        <button
                          type="button"
                          onClick={handleRemoveReceipt}
                          disabled={stage2Submitting}
                          className="p-1.5 rounded-lg text-ink-subtle hover:text-status-danger hover:bg-status-danger-bg cursor-pointer transition-colors"
                          title="Xóa ảnh biên lai"
                          aria-label="Xóa ảnh biên lai"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

                  <input
                    ref={receiptInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        handleReceiptSelected(e.target.files[0]);
                      }
                    }}
                    disabled={stage2Submitting}
                    className="hidden"
                  />
                </div>

                {/* Input: Ghi chú đối soát (tùy chọn) */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="ghiChuHoanTien"
                    className="text-xs font-semibold text-ink-secondary"
                  >
                    Ghi chú đối soát hoàn tiền (tùy chọn)
                  </label>
                  <textarea
                    id="ghiChuHoanTien"
                    rows={2}
                    value={stage2Form.ghiChu}
                    onChange={(e) =>
                      setStage2Form((prev) => ({ ...prev, ghiChu: e.target.value }))
                    }
                    placeholder="Ví dụ: Đã chuyển khoản qua app Vietcombank lúc 10h15, khách hàng đã xác nhận nhận tiền..."
                    className="w-full px-3.5 py-2 bg-surface-subtle border border-line-strong rounded-xl text-xs text-ink placeholder-ink-subtle focus:bg-surface-card focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 bg-surface-subtle/75 border-t border-line flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleCloseStage2Modal}
                  disabled={stage2Submitting}
                  className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-hover text-xs font-semibold transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  onClick={handleConfirmStage2}
                  disabled={
                    stage2Submitting ||
                    !stage2Form.maGiaoDich.trim() ||
                    (isCancelOnlineRefund(stage2ModalItem) &&
                      !receiptImage?.file &&
                      !stage2ModalItem.AnhBienLaiHoanTien)
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-status-success-strong hover:bg-status-success-text text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {stage2Submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Đang chốt hoàn tiền...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Xác nhận đã chuyển tiền</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ── LIGHTBOX IMAGE MODAL ── */}
      {lightboxOpen && lightboxImages.length > 0 &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxOpen(false);
            }}
            className="fixed inset-0 z-[70] bg-ink/90 flex flex-col items-center justify-between p-4 select-none"
          >
            <div className="w-full max-w-5xl flex items-center justify-between text-white py-2">
              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-full text-xs font-semibold tabular-nums bg-white/10 border border-white/20">
                  Ảnh xem chi tiết {lightboxIndex + 1} / {lightboxImages.length}
                </span>
                <a
                  href={formatImageUrl(lightboxImages[lightboxIndex])}
                  target="_blank"
                  rel="noreferrer"
                  className="hidden sm:inline-flex items-center gap-1 text-xs text-white/80 hover:text-white underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mở ảnh gốc</span>
                </a>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="p-2 rounded-xl text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Đóng trình xem ảnh"
              >
                <X className="w-6 h-6" aria-hidden="true" />
              </button>
            </div>

            <div className="relative w-full max-w-5xl flex-1 flex items-center justify-center min-h-0 py-2">
              {lightboxImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex(
                      (prev) => (prev - 1 + lightboxImages.length) % lightboxImages.length
                    )
                  }
                  className="absolute left-2 sm:left-4 z-10 p-2 sm:p-3 rounded-full bg-ink/70 hover:bg-ink text-white border border-white/20 transition-colors cursor-pointer"
                  aria-label="Ảnh trước"
                >
                  <ChevronLeft className="w-6 h-6" aria-hidden="true" />
                </button>
              )}

              <img
                src={formatImageUrl(lightboxImages[lightboxIndex])}
                alt={`Ảnh chi tiết ${lightboxIndex + 1}`}
                className="max-h-[75vh] max-w-full object-contain rounded-xl shadow-modal"
              />

              {lightboxImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((prev) => (prev + 1) % lightboxImages.length)
                  }
                  className="absolute right-2 sm:right-4 z-10 p-2 sm:p-3 rounded-full bg-ink/70 hover:bg-ink text-white border border-white/20 transition-colors cursor-pointer"
                  aria-label="Ảnh tiếp theo"
                >
                  <ChevronRight className="w-6 h-6" aria-hidden="true" />
                </button>
              )}
            </div>

            {lightboxImages.length > 1 && (
              <div className="w-full max-w-5xl py-2 flex items-center justify-center gap-2 overflow-x-auto">
                {lightboxImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className={`w-14 h-14 rounded-lg overflow-hidden cursor-pointer border-2 transition-opacity ${
                      idx === lightboxIndex
                        ? 'border-brand-400 opacity-100'
                        : 'border-white/20 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={formatImageUrl(img)}
                      alt={`Thumb ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};

export default AdminRefundsPage;
