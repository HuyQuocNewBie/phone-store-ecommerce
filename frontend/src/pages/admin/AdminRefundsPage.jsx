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
  Eye,
  ZoomIn,
  X,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ClipboardCheck,
  MessageSquareQuote,
  Banknote,
  ShieldCheck,
  Loader2,
  ImageOff,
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
  { id: 'ChoDuyet', label: 'Chờ duyệt hoàn tiền (GĐ 1)' },
  { id: 'DangHoanTien', label: 'Đang xử lý chuyển tiền (GĐ 2)' },
  { id: 'DaHoanTien', label: 'Đã hoàn tiền' },
];

const REFUND_TYPE_FILTERS = [
  { id: 'ALL', label: 'Tất cả loại' },
  { id: 'HuyDonOnline', label: 'Hoàn tiền hủy đơn Online (VNPay/ZaloPay)' },
  { id: 'DoiTraSauGiao', label: 'Đổi trả sau giao' },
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

const parseProofImages = (item) => {
  if (Array.isArray(item?.HinhAnhProofList) && item.HinhAnhProofList.length > 0) {
    return item.HinhAnhProofList;
  }
  if (!item?.HinhAnhProof) return [];
  try {
    const parsed = JSON.parse(item.HinhAnhProof);
    if (Array.isArray(parsed)) {
      return parsed.map((u) => String(u).trim()).filter(Boolean);
    }
  } catch {
    // Fallback comma-separated or single URL
  }
  return String(item.HinhAnhProof)
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
};

/**
 * Phân tích và hiển thị thông tin kênh hoàn tiền chuẩn thực tế
 */
const resolveChannelInfo = (item) => {
  const method = String(
    item?.PhuongThucThanhToan || item?.PhuongThucHoanTien || ''
  ).trim();
  const upper = method.toUpperCase();
  const isVnpay = upper.includes('VNPAY') || upper.includes('VN PAY');
  const isZalopay = upper.includes('ZALO');

  if (isCancelOnlineRefund(item)) {
    const gatewayName = isVnpay ? 'VNPay' : isZalopay ? 'ZaloPay' : 'VNPay/ZaloPay';
    return {
      key: isVnpay ? 'VNPAY_CANCEL' : isZalopay ? 'ZALOPAY_CANCEL' : 'ONLINE_CANCEL',
      gatewayName,
      label: `Hoàn tiền hủy đơn Online (${gatewayName})`,
      shortLabel: `Hủy đơn ${gatewayName}`,
      channelBadgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: isZalopay ? Wallet : CreditCard,
      isAuto: false,
      description: `Khách hủy đơn đã thanh toán qua ${gatewayName} ở trạng thái Chờ xác nhận. Admin kiểm tra thông tin ngân hàng / VietQR của khách, chuyển khoản hoàn trả và tải ảnh biên lai xác nhận.`,
      guideNote:
        'Admin kiểm tra thông tin tài khoản ngân hàng hoặc quét mã VietQR của khách để chuyển khoản hoàn trả 100% số tiền đã thanh toán, sau đó nhập Mã giao dịch ngân hàng và tải lên ảnh biên lai xác nhận hoàn tất.',
      refPrefix: isVnpay ? 'VNP-CANCEL' : 'ZLP-CANCEL',
    };
  }

  if (isVnpay) {
    return {
      key: 'VNPAY',
      gatewayName: 'VNPay',
      label: 'Hoàn tự động về cổng VNPay',
      shortLabel: 'Cổng VNPay',
      channelBadgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      icon: CreditCard,
      isAuto: true,
      description: 'Đơn thanh toán online qua VNPay. Lệnh hoàn sẽ được kích hoạt về thẻ/tài khoản VNPay của khách.',
      guideNote:
        'Admin thực hiện đối soát hoàn tiền qua Cổng quản trị VNPay Merchant hoặc chuyển khoản, sau đó nhập Mã giao dịch hoàn tiền (Refund Transaction ID) và tải ảnh biên lai (nếu có) để đối soát.',
      refPrefix: 'VNP-REF',
    };
  }

  if (isZalopay) {
    return {
      key: 'ZALOPAY',
      gatewayName: 'ZaloPay',
      label: 'Hoàn tự động về cổng ZaloPay',
      shortLabel: 'Ví ZaloPay',
      channelBadgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      icon: Wallet,
      isAuto: true,
      description: 'Đơn thanh toán online qua ZaloPay. Lệnh hoàn sẽ chuyển trả về ví ZaloPay của khách.',
      guideNote:
        'Admin thực hiện đối soát hoàn tiền qua Cổng đối tác ZaloPay Merchant, sau đó nhập Mã giao dịch hoàn trả của ZaloPay để đối soát.',
      refPrefix: 'ZLP-REF',
    };
  }

  return {
    key: 'COD',
    gatewayName: 'COD',
    label: 'Chuyển khoản ngân hàng cho đơn COD',
    shortLabel: 'Chuyển khoản (COD)',
    channelBadgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: Landmark,
    isAuto: false,
    description: 'Đơn thanh toán tiền mặt khi nhận hàng (COD). Admin thực hiện chuyển khoản ngân hàng trực tiếp cho khách.',
    guideNote:
      'Admin thực hiện Chuyển khoản ngân hàng (Internet Banking) tới tài khoản của khách hàng, sau đó nhập Mã tham chiếu ngân hàng (FT... / REF...) và tải ảnh biên lai (nếu có) để đối soát.',
    refPrefix: 'REF-BANK',
  };
};

const ProofImageTile = ({ imgUrl, index, isSingle, onOpen }) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [imgUrl]);

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group relative rounded-xl border border-slate-200 overflow-hidden bg-slate-50 cursor-pointer shadow-2xs hover:shadow-md hover:border-blue-400 transition-all text-left ${
        isSingle ? 'w-full max-w-sm h-44 sm:h-48' : 'w-full h-28 sm:h-32'
      }`}
      title="Bấm vào ảnh để phóng to"
    >
      {hasError ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-slate-400 p-2 text-center">
          <ImageOff className="w-5 h-5" />
          <span className="text-[11px] font-medium">Không tải được ảnh</span>
        </div>
      ) : (
        <img
          src={formatImageUrl(imgUrl)}
          alt={`Ảnh minh họa lỗi ${index + 1}`}
          onError={() => setHasError(true)}
          className={`w-full h-full transition-transform duration-200 group-hover:scale-[1.03] ${
            isSingle ? 'object-contain p-1.5' : 'object-cover'
          }`}
        />
      )}
      <div className="absolute inset-0 bg-slate-900/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/60 text-[11px] font-semibold backdrop-blur-sm">
          <ZoomIn className="w-3.5 h-3.5" />
          Phóng to
        </span>
      </div>
      {!isSingle && (
        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px] font-mono">
          #{index + 1}
        </span>
      )}
    </button>
  );
};

const AdminRefundsPage = () => {
  const [returnsList, setReturnsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [refundFilter, setRefundFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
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

  // Fetch danh sách phiếu đổi trả từ Admin API (hoặc fallback sang Warehouse)
  const fetchPassedReturns = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      let res;
      try {
        res = await api.get('/admin/returns');
      } catch {
        // Fallback sang /warehouse/returns nếu route /admin/returns chưa load
        res = await api.get('/warehouse/returns', {
          params: { ketQua: 'Dat' },
        });
      }

      const rawData = Array.isArray(res.data?.data) ? res.data.data : [];
      const eligibleOnly = rawData.filter(
        (r) => r.KetQuaKiemDinh === 'Dat' || isCancelOnlineRefund(r)
      );
      setReturnsList(eligibleOnly);
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể tải danh sách phiếu đổi trả đạt kiểm định';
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
    const cancelOnlineCount = returnsList.filter((r) => isCancelOnlineRefund(r)).length;
    const postDeliveryReturnCount = returnsList.length - cancelOnlineCount;

    const getRefundAmt = (r) => Number(r.SoTienHoan ?? r.TongTien) || 0;
    const pendingAmount = pendingList.reduce((sum, r) => sum + getRefundAmt(r), 0);
    const processingAmount = processingList.reduce((sum, r) => sum + getRefundAmt(r), 0);
    const refundedAmount = refundedList.reduce((sum, r) => sum + getRefundAmt(r), 0);

    return {
      total: returnsList.length,
      cancelOnlineCount,
      postDeliveryReturnCount,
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
      if (typeFilter === 'HuyDonOnline' && !isCancelOnlineRefund(item)) {
        return false;
      }
      if (typeFilter === 'DoiTraSauGiao' && isCancelOnlineRefund(item)) {
        return false;
      }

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
      const ghiChuKho = String(item.GhiChuKho || '').toLowerCase();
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
        ghiChuKho.includes(keyword) ||
        maGiaoDich.includes(keyword) ||
        kenhHoan.includes(keyword) ||
        pttt.includes(keyword) ||
        bankInfo.includes(keyword)
      );
    });
  }, [returnsList, refundFilter, typeFilter, searchQuery]);

  // Reset về trang 1 khi đổi bộ lọc hoặc từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [refundFilter, typeFilter, searchQuery]);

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
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      {/* ── Top Header & Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight flex items-center gap-2.5">
            <Banknote className="w-7 h-7 text-emerald-600" />
            Phê duyệt &amp; Đối soát Hoàn tiền (Đổi trả &amp; Hủy đơn Online)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Xử lý hoàn tiền đổi trả sau kiểm định và hoàn tiền hủy đơn Online (VNPay/ZaloPay): kiểm tra ngân hàng/VietQR, chuyển khoản &amp; tải ảnh biên lai xác nhận.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => fetchPassedReturns({ silent: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 hover:bg-slate-50 text-xs font-semibold transition-all shadow-xs disabled:opacity-60 cursor-pointer"
            title="Tải lại danh sách hoàn tiền"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                loading || refreshing ? 'animate-spin text-emerald-600' : ''
              }`}
            />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* ── 4 KPI Summary Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Tổng kiểm định Đạt */}
        <button
          type="button"
          onClick={() => setRefundFilter('ALL')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center justify-between cursor-pointer ${
            refundFilter === 'ALL'
              ? 'border-blue-400 ring-2 ring-blue-500/15 shadow-md'
              : 'border-slate-200 hover:border-slate-300 shadow-xs'
          }`}
        >
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Tổng yêu cầu hoàn tiền
            </p>
            <h3 className="text-2xl font-bold text-slate-800 mt-1">{metrics.total}</h3>
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              {metrics.cancelOnlineCount} hủy Online · {metrics.postDeliveryReturnCount} đổi trả
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </button>

        {/* Card 2: Chờ duyệt lệnh (GĐ 1) */}
        <button
          type="button"
          onClick={() => setRefundFilter('ChoDuyet')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center justify-between cursor-pointer ${
            refundFilter === 'ChoDuyet'
              ? 'border-amber-400 ring-2 ring-amber-500/15 shadow-md'
              : 'border-slate-200 hover:border-amber-200 shadow-xs'
          }`}
        >
          <div>
            <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider flex items-center gap-1">
              <span>Chờ duyệt lệnh (GĐ 1)</span>
            </p>
            <h3 className="text-2xl font-bold text-amber-600 mt-1">
              {metrics.pendingCount}
            </h3>
            <span className="text-[11px] text-amber-600 font-semibold mt-0.5 block truncate max-w-[150px]">
              Cần duyệt: {formatCurrency(metrics.pendingAmount)}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <Clock className="w-5 h-5 animate-pulse" />
          </div>
        </button>

        {/* Card 3: Đang chuyển tiền (GĐ 2) */}
        <button
          type="button"
          onClick={() => setRefundFilter('DangHoanTien')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center justify-between cursor-pointer ${
            refundFilter === 'DangHoanTien'
              ? 'border-indigo-400 ring-2 ring-indigo-500/15 shadow-md'
              : 'border-slate-200 hover:border-indigo-200 shadow-xs'
          }`}
        >
          <div>
            <p className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wider flex items-center gap-1">
              <span>Đang hoàn tiền (GĐ 2)</span>
            </p>
            <h3 className="text-2xl font-bold text-indigo-600 mt-1">
              {metrics.processingCount}
            </h3>
            <span className="text-[11px] text-indigo-600 font-semibold mt-0.5 block truncate max-w-[150px]">
              Chờ CK: {formatCurrency(metrics.processingAmount)}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
        </button>

        {/* Card 4: Đã hoàn tất */}
        <button
          type="button"
          onClick={() => setRefundFilter('DaHoanTien')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center justify-between cursor-pointer ${
            refundFilter === 'DaHoanTien'
              ? 'border-emerald-400 ring-2 ring-emerald-500/15 shadow-md'
              : 'border-slate-200 hover:border-emerald-200 shadow-xs'
          }`}
        >
          <div>
            <p className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
              Đã hoàn tiền
            </p>
            <h3 className="text-2xl font-bold text-emerald-600 mt-1">
              {metrics.refundedCount}
            </h3>
            <span className="text-[11px] text-emerald-600 font-semibold mt-0.5 block truncate max-w-[150px]">
              Đã hoàn: {formatCurrency(metrics.refundedAmount)}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* ── Filter Tabs & Search Bar ── */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-3">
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
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-96">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã đơn, STK, ngân hàng, mã GD, khách hàng..."
              className="w-full pl-9 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Bộ lọc theo loại yêu cầu: Hủy đơn Online vs Đổi trả sau giao */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Phân loại:
          </span>
          {REFUND_TYPE_FILTERS.map((tf) => {
            const active = typeFilter === tf.id;
            const count =
              tf.id === 'ALL'
                ? metrics.total
                : tf.id === 'HuyDonOnline'
                ? metrics.cancelOnlineCount
                : metrics.postDeliveryReturnCount;

            return (
              <button
                key={tf.id}
                type="button"
                onClick={() => setTypeFilter(tf.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                  active
                    ? tf.id === 'HuyDonOnline'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>{tf.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Main Content List ── */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
          <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">
            Đang tải danh sách phiếu đổi trả đạt kiểm định...
          </p>
        </div>
      ) : error ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-3 shadow-xs">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <p className="text-slate-700 font-semibold">{error}</p>
          <button
            type="button"
            onClick={() => fetchPassedReturns()}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : filteredReturns.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-14 text-center shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <RotateCcw className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-800">
            Không tìm thấy yêu cầu hoàn tiền phù hợp
          </h3>
          {(searchQuery || refundFilter !== 'ALL' || typeFilter !== 'ALL') && (
            <div className="mt-2 space-y-3">
              <p className="text-xs text-slate-500">
                Không tìm thấy yêu cầu hoàn tiền khớp với bộ lọc hiện tại.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setRefundFilter('ALL');
                  setTypeFilter('ALL');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Đặt lại bộ lọc
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-4">
            {paginatedReturns.map((item) => {
            const isCancelOnline = isCancelOnlineRefund(item);
            const isPendingApproval = isPendingRefundStatus(item.TrangThaiHoanTien);
            const isProcessingRefund = item.TrangThaiHoanTien === 'DangHoanTien';
            const isRefunded = item.TrangThaiHoanTien === 'DaHoanTien';
            const refundAmount = Number(item.SoTienHoan ?? item.TongTien) || 0;
            const hasCustomerBankInfo = Boolean(
              item.TenNganHang || item.SoTaiKhoan || item.ChuTaiKhoan || item.AnhQRHoanTien
            );

            const channel = resolveChannelInfo(item);
            const ChannelIcon = channel.icon;

            const proofImages = parseProofImages(item);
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
              <div
                key={item.MaPhieuDoiTra}
                className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
                  isPendingApproval
                    ? isCancelOnline
                      ? 'border-rose-300 ring-1 ring-rose-200/80'
                      : 'border-amber-300 ring-1 ring-amber-200/80'
                    : isProcessingRefund
                    ? 'border-indigo-300 ring-1 ring-indigo-200/80'
                    : 'border-emerald-200'
                }`}
              >
                {/* ── Card Header ── */}
                <div className="px-5 py-3.5 bg-slate-50/90 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-900 text-white">
                      Phiếu #{String(item.MaPhieuDoiTra).padStart(4, '0')}
                    </span>
                    <span className="text-xs font-semibold text-slate-700">
                      Đơn hàng:{' '}
                      <strong className="text-blue-600 font-mono">{orderCode}</strong>
                    </span>
                    <span className="text-xs text-slate-400 hidden sm:inline">•</span>
                    <div className="flex items-center gap-1 text-xs text-slate-500">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{formatDateTime(item.NgayTao)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Nhãn phân biệt: Hoàn tiền hủy đơn Online (VNPay/ZaloPay) vs Đổi trả sau giao */}
                    {isCancelOnline ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        <Ban className="w-3.5 h-3.5 text-rose-600" />
                        <span>Hoàn tiền hủy đơn Online (VNPay/ZaloPay)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Kiểm định Kho: Đạt</span>
                      </span>
                    )}

                    {/* Badge Trạng thái 2 giai đoạn */}
                    {isPendingApproval ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                        <Clock className="w-3.5 h-3.5 animate-pulse" />
                        <span>Chờ duyệt hoàn tiền</span>
                      </span>
                    ) : isProcessingRefund ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 border border-indigo-300">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                        <span>Đang hoàn tiền (Chờ đối soát)</span>
                      </span>
                    ) : isRefunded ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Đã hoàn tiền thành công</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {item.TrangThaiHoanTien}
                      </span>
                    )}
                  </div>
                </div>

                {/* ── Card Body ── */}
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Cột trái: Sản phẩm, Khách hàng, Số tiền hoàn & Thông tin ngân hàng/VietQR (5 cols) */}
                    <div className="lg:col-span-5 space-y-3.5 border-b lg:border-b-0 lg:border-r border-slate-200 pb-4 lg:pb-0 lg:pr-5">
                      {/* Sản phẩm */}
                      <div className="flex items-start gap-3.5 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                        <div className="w-16 h-16 rounded-lg bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-1">
                          {productImg ? (
                            <img
                              src={formatImageUrl(productImg)}
                              alt={item.TenSanPham}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Smartphone className="w-8 h-8 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-bold text-slate-900 leading-snug truncate">
                            {item.TenSanPham || `Sản phẩm #${item.MaSanPham}`}
                          </h4>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200/80">
                              {`Màu: ${mauSac || 'N/A'} | Dung lượng: ${dungLuong || 'N/A'}`}
                            </span>
                            <span className="text-xs font-semibold text-slate-600">
                              SL: {item.SoLuong || 1}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1 truncate">
                            Ghi chú đơn:{' '}
                            <span className={orderNote ? 'text-slate-700' : 'italic text-slate-400'}>
                              {orderNote || 'Không có'}
                            </span>
                          </p>
                        </div>
                      </div>

                      {/* Box Số tiền hoàn */}
                      <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between">
                        <span className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                          <Banknote className="w-4 h-4 text-emerald-600" />
                          Số tiền cần hoàn trả:
                        </span>
                        <span className="text-base font-extrabold text-emerald-700">
                          {formatCurrency(refundAmount)}
                        </span>
                      </div>

                      {/* Chi tiết khách hàng */}
                      <div className="space-y-1.5 text-xs text-slate-600 px-1">
                        <div className="flex items-center gap-2">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-semibold text-slate-800">
                            {item.TenKhachHang || item.TaiKhoan || 'Khách hàng'}
                          </span>
                        </div>
                        {item.SoDienThoai && (
                          <div className="flex items-center gap-2">
                            <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="font-mono">{item.SoDienThoai}</span>
                          </div>
                        )}
                      </div>

                      {/* Box Thông tin ngân hàng / VietQR nhận hoàn tiền của khách */}
                      {hasCustomerBankInfo && (
                        <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2 text-xs">
                          <div className="flex items-center gap-1.5 font-bold text-blue-900">
                            <Landmark className="w-3.5 h-3.5 text-blue-600" />
                            <span>Thông tin nhận tiền hoàn của khách</span>
                          </div>

                          {(item.TenNganHang || item.SoTaiKhoan || item.ChuTaiKhoan) && (
                            <div className="space-y-1 bg-white/90 p-2.5 rounded-lg border border-blue-100">
                              {item.TenNganHang && (
                                <div className="flex justify-between gap-2">
                                  <span className="text-slate-500">Ngân hàng:</span>
                                  <span className="font-bold text-slate-900 text-right">{item.TenNganHang}</span>
                                </div>
                              )}
                              {item.SoTaiKhoan && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-500">Số TK:</span>
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono font-bold text-blue-800">{item.SoTaiKhoan}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyCode(item.SoTaiKhoan)}
                                      className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                                      title="Sao chép số tài khoản"
                                    >
                                      {copiedCode === item.SoTaiKhoan ? (
                                        <Check className="w-3 h-3 text-emerald-600" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                    </button>
                                  </div>
                                </div>
                              )}
                              {item.ChuTaiKhoan && (
                                <div className="flex justify-between gap-2">
                                  <span className="text-slate-500">Chủ TK:</span>
                                  <span className="font-bold text-slate-900 uppercase text-right">{item.ChuTaiKhoan}</span>
                                </div>
                              )}
                            </div>
                          )}

                          {item.AnhQRHoanTien && (
                            <button
                              type="button"
                              onClick={() => handleOpenLightbox([item.AnhQRHoanTien], 0)}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold hover:bg-emerald-100 transition-colors cursor-pointer"
                              title="Xem ảnh mã VietQR nhận hoàn tiền"
                            >
                              <ZoomIn className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Xem ảnh mã VietQR nhận tiền</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Cột phải: Kênh hoàn tiền, Tiến độ đối soát, Lý do & Ảnh bằng chứng (7 cols) */}
                    <div className="lg:col-span-7 space-y-4">
                      {/* ── Box Kênh Hoàn Tiền Chuẩn Nghiệp Vụ Thực Tế ── */}
                      <div className={`p-4 rounded-xl border ${
                        isPendingApproval
                          ? 'bg-amber-50/50 border-amber-200'
                          : isProcessingRefund
                          ? 'bg-indigo-50/60 border-indigo-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800 flex items-center gap-2 flex-wrap">
                            <ChannelIcon className={`w-4 h-4 ${
                              isCancelOnline
                                ? 'text-rose-600'
                                : channel.key === 'COD'
                                ? 'text-emerald-600'
                                : 'text-blue-600'
                            }`} />
                            <span>Kênh hoàn tiền:</span>
                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${channel.channelBadgeClass}`}>
                              {channel.label}
                            </span>
                            {isCancelOnline && (
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                Cổng gốc: {item.PhuongThucThanhToan || channel.gatewayName}
                              </span>
                            )}
                          </span>
                        </div>

                        {/* Tình trạng đối soát cụ thể theo từng giai đoạn */}
                        {isProcessingRefund ? (
                          <div className="mt-3 p-3 rounded-lg bg-indigo-100/70 border border-indigo-200 text-xs text-indigo-950 space-y-1.5">
                            <div className="flex items-center gap-2 font-bold text-indigo-900">
                              <RefreshCw className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
                              <span>Giai đoạn 2: Lệnh hoàn tiền đã được tạo</span>
                            </div>
                            <p className="text-indigo-800 text-[11px] leading-relaxed">
                              {channel.guideNote}
                            </p>
                          </div>
                        ) : isRefunded ? (
                          <div className="mt-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                <span>Đã đối soát &amp; chuyển tiền hoàn tất</span>
                              </div>
                              {item.NgayHoanTien && (
                                <span className="text-[11px] text-emerald-700">
                                  Lúc: {formatDateTime(item.NgayHoanTien)}
                                </span>
                              )}
                            </div>

                            {/* Mã giao dịch hoàn tiền thực tế */}
                            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-md border border-emerald-200">
                              <span className="text-[11px] font-semibold text-slate-500">Mã GD / Tham chiếu:</span>
                              <span className="font-mono font-bold text-emerald-800 text-xs sm:text-sm">
                                {item.MaGiaoDichHoanTien || 'REF-HETHONG-DONE'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyCode(item.MaGiaoDichHoanTien || 'REF-HETHONG-DONE')}
                                className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium transition-colors cursor-pointer"
                                title="Sao chép mã giao dịch"
                              >
                                {copiedCode === (item.MaGiaoDichHoanTien || 'REF-HETHONG-DONE') ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span className="text-emerald-600">Đã chép</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Chép mã</span>
                                  </>
                                )}
                              </button>
                            </div>

                            {item.AnhBienLaiHoanTien && (
                              <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-md border border-emerald-200">
                                <div className="flex items-center gap-2 min-w-0">
                                  <img
                                    src={formatImageUrl(item.AnhBienLaiHoanTien)}
                                    alt="Biên lai chuyển khoản hoàn tiền"
                                    className="w-10 h-10 rounded-md object-cover border border-emerald-200 shrink-0"
                                  />
                                  <span className="text-[11px] font-semibold text-emerald-900 truncate">
                                    Biên lai chuyển khoản xác nhận hoàn tất
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleOpenLightbox([item.AnhBienLaiHoanTien], 0)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[11px] font-bold transition-colors shrink-0 cursor-pointer"
                                >
                                  <Receipt className="w-3.5 h-3.5" />
                                  <span>Xem biên lai</span>
                                </button>
                              </div>
                            )}

                            {item.GhiChuHoanTien && (
                              <p className="text-[11px] text-emerald-800 italic">
                                Ghi chú đối soát: {item.GhiChuHoanTien}
                              </p>
                            )}
                          </div>
                        ) : null}
                      </div>

                      {/* Lý do của khách hàng */}
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
                          <MessageSquareQuote className="w-3.5 h-3.5 text-blue-600" />
                          <span>
                            {isCancelOnline
                              ? 'Lý do hủy đơn của khách hàng:'
                              : 'Lý do đổi trả của khách hàng:'}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed italic">
                          &ldquo;{item.LyDo || 'Không có mô tả chi tiết'}&rdquo;
                        </div>
                      </div>

                      {/* Đối với Đổi trả sau giao: Ảnh minh họa lỗi + Biên bản kiểm định Kho */}
                      {!isCancelOnline ? (
                        <>
                          {/* Ảnh chứng minh lỗi */}
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                <Eye className="w-3.5 h-3.5 text-slate-500" />
                                Ảnh minh họa của khách ({proofImages.length})
                              </span>
                              {proofImages.length > 0 && (
                                <span className="text-[11px] text-slate-400">
                                  Bấm vào ảnh để phóng to
                                </span>
                              )}
                            </div>
                            {proofImages.length === 0 ? (
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-400 text-center">
                                Khách hàng không đính kèm ảnh
                              </div>
                            ) : proofImages.length === 1 ? (
                              <ProofImageTile
                                imgUrl={proofImages[0]}
                                index={0}
                                isSingle
                                onOpen={() => handleOpenLightbox(proofImages, 0)}
                              />
                            ) : (
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                {proofImages.map((imgUrl, idx) => (
                                  <ProofImageTile
                                    key={idx}
                                    imgUrl={imgUrl}
                                    index={idx}
                                    isSingle={false}
                                    onOpen={() => handleOpenLightbox(proofImages, idx)}
                                  />
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Biên bản kiểm định Kho */}
                          <div>
                            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 mb-1">
                              <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Biên bản kiểm định của Kho:</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs text-emerald-900 leading-relaxed whitespace-pre-line">
                              {item.GhiChuKho || 'Kho xác nhận sản phẩm đạt điều kiện đổi trả.'}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="p-3 rounded-xl bg-rose-50/60 border border-rose-200 text-xs text-rose-900 flex items-start gap-2">
                          <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-bold">Đơn hủy Online ở trạng thái Chờ xác nhận</p>
                            <p className="text-[11px] text-rose-800/90 mt-0.5">
                              Đơn hàng chưa xuất kho; tồn kho biến thể và voucher đã được hệ thống tự động hoàn lại. Admin chỉ cần kiểm tra thông tin ngân hàng / VietQR, chuyển khoản hoàn tiền và tải ảnh biên lai xác nhận.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ── Card Footer & Action Buttons ── */}
                  <div className="pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      <span>Trạng thái đơn hàng:</span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold border border-slate-200">
                        {item.TrangThaiDonHang || 'YeuCauDoiTra'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* NÚT GIAI ĐOẠN 1: ChoDuyet -> DangHoanTien */}
                      {isPendingApproval && (
                        <button
                          type="button"
                          onClick={() => handleOpenStage1Modal(item)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-amber-600/20 transition-all cursor-pointer"
                        >
                          <FileCheck className="w-4 h-4" />
                          <span>Duyệt yêu cầu hoàn tiền</span>
                        </button>
                      )}

                      {/* NÚT GIAI ĐOẠN 2: DangHoanTien -> DaHoanTien */}
                      {isProcessingRefund && (
                        <button
                          type="button"
                          onClick={() => handleOpenStage2Modal(item)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-emerald-600/25 transition-all cursor-pointer animate-pulse"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Xác nhận đã chuyển tiền</span>
                        </button>
                      )}

                      {/* TRẠNG THÁI HOÀN TẤT */}
                      {isRefunded && (
                        <div className="inline-flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>Đã hoàn tất hoàn tiền</span>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredReturns.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            className="rounded-2xl border border-slate-200 shadow-sm"
          />
        </div>
      )}

      {/* ── MODAL GIAI ĐOẠN 1: DUYỆT YÊU CẦU HOÀN TIỀN & TẠO LỆNH ── */}
      {stage1ModalItem &&
        createPortal(
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              {/* Modal Header */}
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                    <FileCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-800">
                      Duyệt Yêu Cầu Hoàn Tiền
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStage1ModalItem(null)}
                  disabled={stage1Submitting}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-4">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Loại yêu cầu:</span>
                    <span className={`font-bold ${isCancelOnlineRefund(stage1ModalItem) ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {isCancelOnlineRefund(stage1ModalItem)
                        ? 'Hoàn tiền hủy đơn Online (VNPay/ZaloPay)'
                        : 'Đổi trả sau giao'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Mã phiếu:</span>
                    <span className="font-mono font-bold text-slate-900">
                      #{String(stage1ModalItem.MaPhieuDoiTra).padStart(4, '0')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Mã đơn hàng:</span>
                    <span className="font-mono font-bold text-blue-600">
                      {stage1ModalItem.CodeDonHang || `#${stage1ModalItem.MaDonHang}`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Khách hàng:</span>
                    <span className="font-semibold text-slate-900">
                      {stage1ModalItem.TenKhachHang || stage1ModalItem.TaiKhoan}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Sản phẩm:</span>
                    <span className="font-semibold text-slate-900 truncate max-w-[250px]">
                      {stage1ModalItem.TenSanPham}
                    </span>
                  </div>
                </div>

                {/* Số tiền hoàn & Kênh thanh toán */}
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-800">
                      Số tiền cần hoàn trả:
                    </span>
                    <span className="text-lg font-extrabold text-amber-900">
                      {formatCurrency(stage1ModalItem.SoTienHoan ?? stage1ModalItem.TongTien)}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-amber-200/80 flex items-center justify-between text-xs">
                    <span className="text-slate-600">Kênh hoàn tiền dự kiến:</span>
                    <span className="font-bold text-slate-900">
                      {resolveChannelInfo(stage1ModalItem).label}
                    </span>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setStage1ModalItem(null)}
                  disabled={stage1Submitting}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  onClick={handleConfirmStage1}
                  disabled={stage1Submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md shadow-amber-600/20 transition-all cursor-pointer disabled:opacity-60"
                >
                  {stage1Submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tạo lệnh...</span>
                    </>
                  ) : (
                    <>
                      <FileCheck className="w-4 h-4" />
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
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] flex flex-col">
              {/* Modal Header */}
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-800">
                      Xác Nhận Đã Chuyển Tiền &amp; Tải Biên Lai
                    </h3>
                    {isCancelOnlineRefund(stage2ModalItem) && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700">
                        Hoàn tiền hủy đơn Online ({stage2ModalItem.PhuongThucThanhToan || 'VNPay/ZaloPay'})
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseStage2Modal}
                  disabled={stage2Submitting}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-4 overflow-y-auto">
                {/* Tóm tắt phiếu & Số tiền */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="text-slate-400 block text-[11px]">Đơn hàng / Phiếu:</span>
                    <span className="font-mono font-bold text-slate-900 block truncate">
                      {stage2ModalItem.CodeDonHang || `#${stage2ModalItem.MaDonHang}`} (Phiếu #{String(stage2ModalItem.MaPhieuDoiTra).padStart(4, '0')})
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                    <span className="text-emerald-700 block text-[11px] font-semibold">Số tiền cần chuyển:</span>
                    <span className="text-base font-extrabold text-emerald-800 block">
                      {formatCurrency(stage2ModalItem.SoTienHoan ?? stage2ModalItem.TongTien)}
                    </span>
                  </div>
                </div>

                {/* Thông tin tài khoản ngân hàng của khách (nếu khách đã cung cấp) */}
                {(stage2ModalItem.TenNganHang || stage2ModalItem.SoTaiKhoan || stage2ModalItem.ChuTaiKhoan) && (
                  <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-blue-900">
                      <Landmark className="w-4 h-4 text-blue-600" />
                      <span>Thông tin tài khoản ngân hàng nhận tiền của khách</span>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-blue-100 space-y-1.5">
                      {stage2ModalItem.TenNganHang && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Ngân hàng:</span>
                          <span className="font-bold text-slate-900">{stage2ModalItem.TenNganHang}</span>
                        </div>
                      )}
                      {stage2ModalItem.SoTaiKhoan && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Số tài khoản:</span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-blue-800 text-sm">
                              {stage2ModalItem.SoTaiKhoan}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyCode(stage2ModalItem.SoTaiKhoan)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium cursor-pointer"
                            >
                              {copiedCode === stage2ModalItem.SoTaiKhoan ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>Chép</span>
                            </button>
                          </div>
                        </div>
                      )}
                      {stage2ModalItem.ChuTaiKhoan && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Chủ tài khoản:</span>
                          <span className="font-bold text-slate-900 uppercase">{stage2ModalItem.ChuTaiKhoan}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Hiển thị trực tiếp Ảnh mã QR nhận hoàn tiền của khách */}
                {stage2ModalItem.AnhQRHoanTien ? (
                  <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 flex flex-col sm:flex-row items-center gap-4">
                    <div className="relative group shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenLightbox([stage2ModalItem.AnhQRHoanTien], 0)}
                        className="w-36 h-36 sm:w-40 sm:h-40 rounded-xl bg-white border-2 border-emerald-400 p-2 shadow-xs hover:shadow-md hover:border-emerald-600 transition-all flex items-center justify-center overflow-hidden cursor-pointer"
                        title="Bấm vào ảnh để phóng to mã QR"
                      >
                        <img
                          src={formatImageUrl(stage2ModalItem.AnhQRHoanTien)}
                          alt="Mã QR nhận hoàn tiền của khách"
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center text-white">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/70 text-[11px] font-semibold backdrop-blur-xs">
                            <ZoomIn className="w-3.5 h-3.5" />
                            Phóng to
                          </span>
                        </div>
                      </button>
                      <span className="text-[10px] text-center text-slate-500 block mt-1">
                        Bấm vào ảnh để phóng to
                      </span>
                    </div>

                    <div className="space-y-2 flex-1 text-center sm:text-left">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold">
                        <Landmark className="w-4 h-4 text-emerald-600" />
                        <span>Mã VietQR nhận hoàn tiền</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Admin quét mã QR trên bằng ứng dụng ngân hàng để chuyển tiền hoàn trả{' '}
                        <strong className="text-emerald-700 font-bold">
                          {formatCurrency(stage2ModalItem.SoTienHoan ?? stage2ModalItem.TongTien)}
                        </strong>{' '}
                        trực tiếp cho khách hàng.
                      </p>
                      <div className="pt-2 border-t border-emerald-200/60 text-xs text-slate-600 space-y-0.5">
                        <div>Khách hàng: <strong className="text-slate-800 font-semibold">{stage2ModalItem.TenKhachHang || stage2ModalItem.TaiKhoan}</strong></div>
                        {stage2ModalItem.SoDienThoai && (
                          <div>SĐT: <strong className="text-slate-800 font-mono">{stage2ModalItem.SoDienThoai}</strong></div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : !(stage2ModalItem.TenNganHang || stage2ModalItem.SoTaiKhoan) ? (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-bold text-amber-900">Không tìm thấy thông tin ngân hàng / mã QR của khách</div>
                      <p className="text-amber-700 text-[11px] leading-relaxed">
                        Vui lòng liên hệ trực tiếp khách hàng qua SĐT ({stage2ModalItem.SoDienThoai || 'N/A'}) để nhận thông tin số tài khoản trước khi chuyển tiền.
                      </p>
                    </div>
                  </div>
                ) : null}

                {/* Input: Mã giao dịch hoàn tiền / Mã tham chiếu ngân hàng */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="maGiaoDich"
                    className="text-xs font-bold text-slate-800 flex items-center gap-1"
                  >
                    <span>Mã giao dịch / Mã tham chiếu ngân hàng</span>
                    <span className="text-rose-500">*</span>
                  </label>

                  <input
                    id="maGiaoDich"
                    type="text"
                    value={stage2Form.maGiaoDich}
                    onChange={(e) =>
                      setStage2Form((prev) => ({ ...prev, maGiaoDich: e.target.value }))
                    }
                    placeholder="VD: FT261205123456 hoặc mã giao dịch trên biên lai"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                    autoFocus
                  />
                </div>

                {/* Upload ảnh biên lai chuyển khoản hoàn tiền */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                    <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Ảnh biên lai chuyển khoản xác nhận hoàn tất</span>
                    {isCancelOnlineRefund(stage2ModalItem) ? (
                      <span className="text-rose-500">*</span>
                    ) : (
                      <span className="text-slate-400 font-normal">(tùy chọn)</span>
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
                      className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 hover:bg-emerald-50 rounded-xl p-4 text-center cursor-pointer transition-all"
                    >
                      <Upload className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
                      <p className="text-xs font-bold text-slate-800">
                        Bấm để chọn ảnh biên lai chuyển khoản hoặc kéo thả vào đây
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Ảnh chụp màn hình chuyển khoản thành công (JPG, PNG, WEBP — tối đa 10MB)
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 p-3 rounded-xl border border-emerald-300 bg-emerald-50/50">
                      <img
                        src={receiptImage.previewUrl}
                        alt="Xem trước ảnh biên lai"
                        className="w-16 h-16 rounded-lg object-cover border border-emerald-200 bg-white shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 truncate">{receiptImage.name}</p>
                        <p className="text-[11px] text-emerald-700 mt-0.5">
                          {(receiptImage.size / (1024 * 1024)).toFixed(2)} MB · Sẵn sàng tải lên
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => !stage2Submitting && receiptInputRef.current?.click()}
                          disabled={stage2Submitting}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                        >
                          Đổi ảnh
                        </button>
                        <button
                          type="button"
                          onClick={handleRemoveReceipt}
                          disabled={stage2Submitting}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Xóa ảnh biên lai"
                        >
                          <Trash2 className="w-4 h-4" />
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
                    className="text-xs font-semibold text-slate-700"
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
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleCloseStage2Modal}
                  disabled={stage2Submitting}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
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
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/25 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {stage2Submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang chốt hoàn tiền...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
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
            className="fixed inset-0 z-[70] bg-black/90 backdrop-blur-md flex flex-col items-center justify-between p-4 select-none"
          >
            <div className="w-full max-w-5xl flex items-center justify-between text-white py-2">
              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-white/10 border border-white/20">
                  Ảnh xem chi tiết {lightboxIndex + 1} / {lightboxImages.length}
                </span>
                <a
                  href={formatImageUrl(lightboxImages[lightboxIndex])}
                  target="_blank"
                  rel="noreferrer"
                  className="hidden sm:inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Mở ảnh gốc
                </a>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-6 h-6" />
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
                  className="absolute left-2 sm:left-4 z-10 p-2 sm:p-3 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 transition-all cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}

              <img
                src={formatImageUrl(lightboxImages[lightboxIndex])}
                alt={`Ảnh chi tiết ${lightboxIndex + 1}`}
                className="max-h-[75vh] max-w-full object-contain rounded-xl shadow-2xl"
              />

              {lightboxImages.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((prev) => (prev + 1) % lightboxImages.length)
                  }
                  className="absolute right-2 sm:right-4 z-10 p-2 sm:p-3 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 transition-all cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              )}
            </div>

            {lightboxImages.length > 1 && (
              <div className="w-full max-w-5xl py-2 flex items-center justify-center gap-2 overflow-x-auto">
                {lightboxImages.map((img, idx) => (
                  <div
                    key={idx}
                    onClick={() => setLightboxIndex(idx)}
                    className={`w-14 h-14 rounded-lg overflow-hidden cursor-pointer border-2 transition-all ${
                      idx === lightboxIndex
                        ? 'border-emerald-500 scale-105'
                        : 'border-white/20 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={formatImageUrl(img)}
                      alt={`Thumb ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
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
