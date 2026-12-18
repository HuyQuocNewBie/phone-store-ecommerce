import React, { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Home,
  ChevronRight,
  ShoppingCart,
  Zap,
  PackageCheck,
  Shield,
  Truck,
  RotateCcw,
  CreditCard,
  Check,
  HardDrive,
  Palette,
  AlertCircle,
  Minus,
  Plus,
  ArrowRight,
  Info,
  Cpu,
  Loader2,
  ZoomIn,
  X,
  Monitor,
  MemoryStick,
  Camera,
  Maximize2,
  Heart,
  Ticket,
  Tag,
  Copy,
  Clock,
  Star,
  ArrowLeftRight,
} from "lucide-react";
import Navbar from "../../components/user/Navbar";
import Footer from "../../components/user/Footer";
import ProductCard from "../../components/user/ProductCard";
import api from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useCart } from "../../context/CartContext";
import { useCompare } from "../../context/CompareContext";
import { useWishlist } from "../../context/WishlistContext";
import SpecDrawer from "../../components/user/SpecDrawer";
import ReviewSection from "../../components/user/ReviewSection";

const PENDING_CART_KEY = "smartzone_pending_cart";

const formatVND = (price) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(price || 0);

const formatCompactVND = (amount) => {
  const num = Number(amount) || 0;
  if (num >= 1000000) {
    const m = num / 1000000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}Tr`;
  }
  if (num >= 1000) {
    const k = num / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(0)}K`;
  }
  return `${num}đ`;
};

const formatDateVN = (dateStr) => {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
};

const normalizeAttr = (value) => {
  if (value === undefined || value === null) return "";
  return String(value).toLowerCase().replace(/\s+/g, "").trim();
};

const copyTextToClipboard = async (text) => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

const findSpec = (specs, keywords) => {
  if (!specs?.length) return null;
  const kws = Array.isArray(keywords) ? keywords : [keywords];
  for (const kw of kws) {
    const found = specs.find(
      (s) =>
        s.TenThongSo?.toLowerCase().includes(kw.toLowerCase()) ||
        s.NhomThongSo?.toLowerCase().includes(kw.toLowerCase())
    );
    if (found) return found.GiaTri;
  }
  return null;
};

const parseDescriptionBlocks = (rawText) => {
  if (!rawText || typeof rawText !== "string") return [];
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.map((line, index) => {
    const labeledMatch = line.match(/^([^:]{2,42}):\s+(.+)$/);
    if (labeledMatch && !labeledMatch[1].includes(". ")) {
      return {
        type: "labeled",
        label: labeledMatch[1].trim(),
        content: labeledMatch[2].trim(),
      };
    }

    const isShortHeading =
      lines.length > 1 &&
      index < lines.length - 1 &&
      line.length <= 48 &&
      !line.includes(":") &&
      !/[.!?;,]$/.test(line);

    if (isShortHeading) {
      return { type: "heading", content: line };
    }

    return { type: "paragraph", content: line };
  });
};

/* ─── Skeleton Loader ────────────────────────────────────────────────────── */
const SkeletonLoader = () => (
  <div className="min-h-screen bg-canvas flex flex-col">
    <Navbar />
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
      <div className="animate-pulse space-y-6">
        <div className="h-4 bg-surface-subtle rounded w-1/3" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          <div className="w-full aspect-square bg-surface-subtle rounded-2xl border border-line" />
          <div className="space-y-4">
            <div className="h-8 bg-surface-subtle rounded-xl w-3/4" />
            <div className="h-5 bg-surface-subtle rounded-xl w-1/4" />
            <div className="h-20 bg-surface-subtle rounded-2xl" />
            <div className="h-24 bg-surface-subtle rounded-2xl" />
            <div className="flex gap-3">
              <div className="h-12 bg-surface-subtle rounded-xl flex-1" />
              <div className="h-12 bg-surface-subtle rounded-xl flex-1" />
            </div>
          </div>
        </div>
      </div>
    </main>
    <Footer />
  </div>
);

/* ─── SpecsModal ─────────────────────────────────────────────────────────── */
const SpecsModal = ({ specGroups, productName, onClose }) => {
  const overlayRef = useRef(null);
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === overlayRef.current) onClose();
      }}
    >
      <div className="absolute inset-0 bg-ink/45" onClick={onClose} />
      <div className="relative w-full max-w-2xl max-h-[90vh] bg-surface-card border border-line rounded-2xl shadow-modal flex flex-col overflow-hidden animate-scale-in">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-ink">Thông số kỹ thuật</h2>
              <p className="text-xs text-ink-muted truncate max-w-xs">{productName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink-muted hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 p-5 space-y-4 bg-canvas">
          {specGroups.length > 0 ? (
            specGroups.map(([groupName, specs]) => (
              <div
                key={groupName}
                className="rounded-2xl bg-surface-card border border-line overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-line-subtle bg-surface-subtle">
                  <h3 className="font-display text-xs font-bold text-brand-700">{groupName}</h3>
                </div>
                <div className="divide-y divide-line-subtle">
                  {specs.map((spec, idx) => (
                    <div
                      key={spec.MaThongSo || idx}
                      className="grid grid-cols-5 gap-3 px-4 py-3 text-xs sm:text-sm"
                    >
                      <div className="col-span-2 font-medium text-ink-muted">{spec.TenThongSo}</div>
                      <div className="col-span-3 font-semibold text-ink leading-relaxed">
                        {spec.GiaTri}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-10 text-ink-subtle text-sm">
              Thông số đang được cập nhật...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ─── ProductDetailPage ──────────────────────────────────────────────────── */
const ProductDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const shouldScrollToReviews =
    location.hash === "#product-reviews-section" ||
    location.hash === "#reviews" ||
    Boolean(location.state?.scrollToReviews);
  const shouldScrollToReviewsRef = useRef(shouldScrollToReviews);
  shouldScrollToReviewsRef.current = shouldScrollToReviews;
  const { isAuthenticated } = useAuth();
  const { addToCart } = useCart();
  const { toggleCompare, isInCompare } = useCompare();
  const { isWished, toggleWishlist } = useWishlist();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [zoomActive, setZoomActive] = useState(false);
  const [activeImage, setActiveImage] = useState("");
  const [imageSlidePhase, setImageSlidePhase] = useState("idle");
  const [mainImageError, setMainImageError] = useState(false);
  const imageTransitionTimerRef = useRef(null);
  const imageRafRef = useRef(null);
  const [reviewSummary, setReviewSummary] = useState({ avgRating: 0, total: 0 });
  const [selectedStorage, setSelectedStorage] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [addingToCart, setAddingToCart] = useState(false);
  const [buyingNow, setBuyingNow] = useState(false);
  const [showSpecsModal, setShowSpecsModal] = useState(false);
  const [showSpecDrawer, setShowSpecDrawer] = useState(false);
  const [suggestedProducts, setSuggestedProducts] = useState([]);
  const [loadingSuggested, setLoadingSuggested] = useState(false);
  const [availableVouchers, setAvailableVouchers] = useState([]);
  const [loadingVouchers, setLoadingVouchers] = useState(false);
  const [copiedVoucherCode, setCopiedVoucherCode] = useState("");

  const fetchProduct = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/products/${id}`);
      if (res.data?.success) {
        const data = res.data.data;
        setProduct(data);
        setZoomActive(false);
        setMainImageError(false);
        if (imageTransitionTimerRef.current) clearTimeout(imageTransitionTimerRef.current);
        if (imageRafRef.current) cancelAnimationFrame(imageRafRef.current);
        setImageSlidePhase("idle");

        const variantList = Array.isArray(data?.variants)
          ? data.variants
          : Array.isArray(data?.bienThe)
            ? data.bienThe
            : [];

        if (variantList.length > 0) {
          const defaultVariant =
            variantList.find(
              (v) => Number(v.TonKho) > 0 && v.TrangThai !== "HetHang" && v.TrangThai !== "NgungBan"
            ) || variantList[0];
          setSelectedStorage(defaultVariant?.DungLuong || data?.DungLuong || "");
          setSelectedColor(defaultVariant?.MauSac || "");
          setActiveImage(data?.Anh || defaultVariant?.AnhBienThe || "");
        } else {
          const fallbackStorages = data?.DungLuong
            ? data.DungLuong.split(",").map((s) => s.trim()).filter(Boolean)
            : [];
          const fallbackColors = data?.MauSac
            ? data.MauSac.split(",").map((c) => c.trim()).filter(Boolean)
            : [];
          setSelectedStorage(fallbackStorages[0] || "");
          setSelectedColor(fallbackColors[0] || "");
          setActiveImage(data?.Anh || "");
        }
        setQuantity(1);
      } else {
        setError("Không tìm thấy sản phẩm");
      }
    } catch (err) {
      if (err.response?.status === 404)
        setError("Sản phẩm không tồn tại hoặc đã ngừng kinh doanh");
      else setError("Không thể tải thông tin sản phẩm. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchProduct();
    if (!shouldScrollToReviewsRef.current) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [fetchProduct]);

  useEffect(() => {
    if (loading || loadingVouchers || !product || !shouldScrollToReviews) return undefined;

    let userInteracted = false;
    const markUserInteracted = () => {
      userInteracted = true;
    };
    window.addEventListener("wheel", markUserInteracted, { passive: true });
    window.addEventListener("touchstart", markUserInteracted, { passive: true });

    const scrollToReviewsTarget = (behavior = "smooth") => {
      const reviewEl = document.getElementById("product-reviews-section");
      if (!reviewEl) return;
      const targetEl = reviewEl.querySelector("h2") || reviewEl;
      const headerHeight = document.querySelector("header")?.getBoundingClientRect().height || 97;
      const targetTop = targetEl.getBoundingClientRect().top + window.scrollY - headerHeight - 12;
      window.scrollTo({ top: Math.max(0, targetTop), behavior });
    };

    const rafId = window.requestAnimationFrame(() => {
      scrollToReviewsTarget("smooth");
    });

    const settleTimerId = window.setTimeout(() => {
      if (userInteracted) return;
      const reviewEl = document.getElementById("product-reviews-section");
      if (!reviewEl) return;
      const targetEl = reviewEl.querySelector("h2") || reviewEl;
      const headerHeight = document.querySelector("header")?.getBoundingClientRect().height || 97;
      const offsetFromHeader = targetEl.getBoundingClientRect().top - (headerHeight + 12);
      if (Math.abs(offsetFromHeader) > 12) {
        scrollToReviewsTarget("smooth");
      }
    }, 450);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimerId);
      window.removeEventListener("wheel", markUserInteracted);
      window.removeEventListener("touchstart", markUserInteracted);
    };
  }, [loading, loadingVouchers, product, shouldScrollToReviews, id]);

  useEffect(() => {
    return () => {
      if (imageTransitionTimerRef.current) clearTimeout(imageTransitionTimerRef.current);
      if (imageRafRef.current) cancelAnimationFrame(imageRafRef.current);
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    let mounted = true;
    const fetchReviewSummary = async () => {
      try {
        const res = await api.get(`/reviews/summary/${id}`);
        if (mounted && res.data?.success && res.data?.data) {
          setReviewSummary({
            avgRating: Number(res.data.data.avgRating || 0),
            total: Number(res.data.data.total || 0),
          });
        } else if (mounted) {
          setReviewSummary({ avgRating: 0, total: 0 });
        }
      } catch {
        if (mounted) setReviewSummary({ avgRating: 0, total: 0 });
      }
    };
    fetchReviewSummary();
    return () => {
      mounted = false;
    };
  }, [id]);

  useEffect(() => {
    let mounted = true;
    const fetchAvailableVouchers = async () => {
      try {
        setLoadingVouchers(true);
        const res = await api.get("/vouchers/available");
        if (mounted && res.data?.success && res.data?.data) {
          const { all, giamGiaDon = [], freeShip = [] } = res.data.data;
          const combined = Array.isArray(all) ? all : [...giamGiaDon, ...freeShip];
          setAvailableVouchers(combined);
        }
      } catch {
        if (mounted) setAvailableVouchers([]);
      } finally {
        if (mounted) setLoadingVouchers(false);
      }
    };
    fetchAvailableVouchers();
    return () => {
      mounted = false;
    };
  }, []);

  const fetchSuggestedProducts = useCallback(async () => {
    try {
      setLoadingSuggested(true);
      const res = await api.get("/products", { params: { limit: 20, page: 1 } });
      if (res.data?.success) {
        const all = res.data.data.filter((p) => String(p.MaSanPham) !== String(id));
        for (let i = all.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [all[i], all[j]] = [all[j], all[i]];
        }
        setSuggestedProducts(all.slice(0, 4));
      }
    } catch {
    } finally {
      setLoadingSuggested(false);
    }
  }, [id]);

  useEffect(() => {
    if (product) fetchSuggestedProducts();
  }, [product, fetchSuggestedProducts]);

  const specGroups = React.useMemo(() => {
    if (!product?.thongsokythuat?.length) return [];
    const groups = {};
    product.thongsokythuat.forEach((spec) => {
      const group = spec.NhomThongSo || "Thông số khác";
      if (!groups[group]) groups[group] = [];
      groups[group].push(spec);
    });
    return Object.entries(groups);
  }, [product]);

  const quickSpecs = React.useMemo(() => {
    if (!product?.thongsokythuat?.length) return [];
    const specs = product.thongsokythuat;
    const screen = findSpec(specs, [
      "kích thước màn hình",
      "man hinh",
      "kich thuoc man",
      "màn hình",
      "screen",
      "display",
    ]);
    const camera = findSpec(specs, [
      "độ phân giải camera",
      "camera",
      "resolution",
      "do phan giai camera",
    ]);
    const ram = findSpec(specs, ["ram", "dung lượng ram", "dung luong ram"]);
    return [
      { key: "screen", label: "Màn hình", value: screen },
      { key: "camera", label: "Camera", value: camera },
      { key: "ram", label: "RAM", value: ram },
    ].filter((s) => s.value);
  }, [product]);

  const descriptionBlocks = React.useMemo(
    () => parseDescriptionBlocks(product?.MoTa),
    [product?.MoTa]
  );

  const isFavorite = product && isWished(product.MaSanPham) === true;

  const variants = React.useMemo(() => {
    if (Array.isArray(product?.variants)) return product.variants;
    if (Array.isArray(product?.bienThe)) return product.bienThe;
    return [];
  }, [product]);

  const siblingVersions = React.useMemo(() => {
    const raw = Array.isArray(product?.siblingVersions) ? product.siblingVersions : [];
    if (raw.length === 0) return [];
    const hasCurrent = raw.some((item) => Number(item.MaSanPham) === Number(product?.MaSanPham));
    if (hasCurrent || !product) return raw;
    return [
      ...raw,
      {
        MaSanPham: Number(product.MaSanPham),
        TenSanPham: product.TenSanPham,
        DungLuong: product.DungLuong || null,
        Gia: Number(product.Gia) || 0,
      },
    ];
  }, [product]);

  const storageList = React.useMemo(() => {
    if (variants.length > 0) {
      return [...new Set(variants.map((v) => v.DungLuong).filter(Boolean))];
    }
    return product?.DungLuong
      ? product.DungLuong.split(",").map((item) => item.trim()).filter(Boolean)
      : [];
  }, [variants, product]);

  const colorList = React.useMemo(() => {
    if (variants.length > 0) {
      return [...new Set(variants.map((v) => v.MauSac).filter(Boolean))];
    }
    return product?.MauSac
      ? product.MauSac.split(",").map((item) => item.trim()).filter(Boolean)
      : [];
  }, [variants, product]);

  const activeStorage = selectedStorage;
  const activeColor = selectedColor;

  const colorOptions = React.useMemo(() => {
    const fallbackImage = product?.Anh || "";
    if (variants.length > 0) {
      const map = new Map();
      variants.forEach((v) => {
        const colorName =
          v.MauSac !== null && v.MauSac !== undefined ? String(v.MauSac).trim() : "";
        if (!colorName) return;
        const key = normalizeAttr(colorName);
        const variantImg =
          v.AnhBienThe !== null &&
          v.AnhBienThe !== undefined &&
          String(v.AnhBienThe).trim() !== ""
            ? String(v.AnhBienThe).trim()
            : null;
        const stock = Number(v.TonKho) || 0;
        const available = stock > 0 && v.TrangThai !== "HetHang" && v.TrangThai !== "NgungBan";

        if (!map.has(key)) {
          map.set(key, {
            name: colorName,
            image: variantImg || fallbackImage,
            hasStock: available,
          });
        } else {
          const existing = map.get(key);
          if (
            variantImg &&
            (!existing.image ||
              existing.image === fallbackImage ||
              (activeStorage && normalizeAttr(v.DungLuong) === normalizeAttr(activeStorage)))
          ) {
            existing.image = variantImg;
          }
          if (available) existing.hasStock = true;
        }
      });
      return Array.from(map.values());
    }

    if (product?.MauSac) {
      return product.MauSac.split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .map((colorName) => ({
          name: colorName,
          image: fallbackImage,
          hasStock: (Number(product?.TonKho) || 0) > 0,
        }));
    }

    return [];
  }, [variants, product, activeStorage]);

  const selectedVariant = React.useMemo(() => {
    if (variants.length === 0) return null;

    if (siblingVersions.length > 0) {
      if (activeColor) {
        const byColor = variants.find((v) => normalizeAttr(v.MauSac) === normalizeAttr(activeColor));
        if (byColor) return byColor;
      }
      return variants[0] || null;
    }

    const hasStorageOptions = storageList.length > 0;
    const hasColorOptions = colorList.length > 0;

    if ((hasStorageOptions && !activeStorage) || (hasColorOptions && !activeColor)) {
      return variants.length === 1 ? variants[0] : null;
    }

    const wantStorage = normalizeAttr(activeStorage);
    const wantColor = normalizeAttr(activeColor);

    const exact = variants.find(
      (v) =>
        (!hasStorageOptions || normalizeAttr(v.DungLuong) === wantStorage) &&
        (!hasColorOptions || normalizeAttr(v.MauSac) === wantColor)
    );
    return exact || null;
  }, [variants, siblingVersions, storageList, colorList, activeStorage, activeColor]);

  const hasVariantMatrix = variants.length > 0;
  const allOptionsSelected =
    (siblingVersions.length > 0 || storageList.length === 0 || Boolean(activeStorage)) &&
    (colorList.length === 0 || Boolean(activeColor));

  const displayPrice =
    selectedVariant && Number(selectedVariant.GiaBan) > 0
      ? Number(selectedVariant.GiaBan)
      : Number(product?.Gia) || 0;

  const displayStock = hasVariantMatrix
    ? selectedVariant
      ? Number(selectedVariant.TonKho) || 0
      : allOptionsSelected
        ? 0
        : Number(product?.TonKho) || 0
    : Number(product?.TonKho) || 0;

  const isOutOfStock = hasVariantMatrix
    ? selectedVariant
      ? Number(selectedVariant.TonKho) <= 0 ||
        selectedVariant.TrangThai === "HetHang" ||
        selectedVariant.TrangThai === "NgungBan"
      : allOptionsSelected
        ? true
        : (product?.TonKho ?? 0) <= 0
    : (product?.TonKho ?? 0) <= 0;

  const mainDisplayImage = activeImage || product?.Anh || "";

  useEffect(() => {
    if (displayStock <= 0) {
      setQuantity(1);
    } else if (quantity > displayStock) {
      setQuantity(displayStock);
    }
  }, [displayStock, selectedVariant?.MaBienThe]);

  const handleSelectSiblingVersion = useCallback(
    (version) => {
      if (!version?.MaSanPham) return;
      if (Number(version.MaSanPham) === Number(product?.MaSanPham)) return;
      navigate(`/products/${version.MaSanPham}`);
    },
    [navigate, product]
  );

  const transitionToImage = useCallback(
    (nextImageUrl, direction = "next") => {
      const targetUrl = nextImageUrl || "";
      const currentUrl = activeImage || product?.Anh || "";
      if (targetUrl === currentUrl) {
        setMainImageError(false);
        return;
      }

      if (imageTransitionTimerRef.current) clearTimeout(imageTransitionTimerRef.current);
      if (imageRafRef.current) cancelAnimationFrame(imageRafRef.current);

      const exitPhase = direction === "prev" ? "exit-right" : "exit-left";
      const enterPhase = direction === "prev" ? "enter-from-left" : "enter-from-right";

      setImageSlidePhase(exitPhase);
      imageTransitionTimerRef.current = setTimeout(() => {
        setActiveImage(targetUrl);
        setMainImageError(false);
        setImageSlidePhase(enterPhase);
        imageRafRef.current = requestAnimationFrame(() => {
          imageRafRef.current = requestAnimationFrame(() => {
            setImageSlidePhase("idle");
          });
        });
      }, 150);
    },
    [activeImage, product?.Anh]
  );

  const handleSelectStorage = useCallback(
    (rom) => {
      const currentStorageIdx = storageList.findIndex(
        (s) => normalizeAttr(s) === normalizeAttr(activeStorage)
      );
      const nextStorageIdx = storageList.findIndex((s) => normalizeAttr(s) === normalizeAttr(rom));
      const direction =
        currentStorageIdx !== -1 && nextStorageIdx !== -1 && nextStorageIdx < currentStorageIdx
          ? "prev"
          : "next";

      setSelectedStorage(rom);
      if (variants.length > 0) {
        const matchedWithColor = variants.find(
          (v) =>
            normalizeAttr(v.DungLuong) === normalizeAttr(rom) &&
            activeColor &&
            normalizeAttr(v.MauSac) === normalizeAttr(activeColor)
        );
        const fallback =
          matchedWithColor || variants.find((v) => normalizeAttr(v.DungLuong) === normalizeAttr(rom));
        if (fallback) {
          if (fallback.MauSac) setSelectedColor(fallback.MauSac);
          transitionToImage(fallback.AnhBienThe || product?.Anh || "", direction);
        }
      }
    },
    [variants, activeColor, activeStorage, storageList, product, transitionToImage]
  );

  const handleSelectColor = useCallback(
    (option) => {
      const currentIdx = colorOptions.findIndex(
        (c) => normalizeAttr(c.name) === normalizeAttr(activeColor)
      );
      const nextIdx = colorOptions.findIndex(
        (c) => normalizeAttr(c.name) === normalizeAttr(option.name)
      );
      const direction =
        currentIdx !== -1 && nextIdx !== -1 && nextIdx < currentIdx ? "prev" : "next";

      setSelectedColor(option.name);
      transitionToImage(option.image || product?.Anh || "", direction);
      setZoomActive(false);

      if (siblingVersions.length === 0 && variants.length > 0 && activeStorage) {
        const existsInStorage = variants.some(
          (v) =>
            normalizeAttr(v.MauSac) === normalizeAttr(option.name) &&
            normalizeAttr(v.DungLuong) === normalizeAttr(activeStorage)
        );
        if (!existsInStorage) {
          const fallbackVariant = variants.find(
            (v) => normalizeAttr(v.MauSac) === normalizeAttr(option.name)
          );
          if (fallbackVariant?.DungLuong) {
            setSelectedStorage(fallbackVariant.DungLuong);
          }
        }
      }
    },
    [colorOptions, activeColor, product, siblingVersions, variants, activeStorage, transitionToImage]
  );

  const getStorageMeta = useCallback(
    (rom) => {
      if (!hasVariantMatrix)
        return { minPrice: Number(product?.Gia) || null, totalStock: product?.TonKho ?? 0 };
      const matched = variants.filter((v) => normalizeAttr(v.DungLuong) === normalizeAttr(rom));
      if (matched.length === 0) return { minPrice: null, totalStock: 0 };
      const prices = matched.map((v) => Number(v.GiaBan) || 0).filter((p) => p > 0);
      const totalStock = matched.reduce((sum, v) => sum + (Number(v.TonKho) || 0), 0);
      return {
        minPrice: prices.length > 0 ? Math.min(...prices) : Number(product?.Gia) || null,
        totalStock,
      };
    },
    [hasVariantMatrix, variants, product]
  );

  const applicableVouchers = React.useMemo(() => {
    if (!availableVouchers.length) return [];
    const price = Number(displayPrice) || 0;
    const eligible = availableVouchers.filter((v) => Number(v.GiaTriToiThieu || 0) <= price);
    return eligible.sort((a, b) => {
      const aShip = a.NhomVoucher === "FreeShip" || a.LoaiGiam === "freeship" ? 1 : 0;
      const bShip = b.NhomVoucher === "FreeShip" || b.LoaiGiam === "freeship" ? 1 : 0;
      if (aShip !== bShip) return aShip - bShip;
      return Number(b.GiaTriGiam || 0) - Number(a.GiaTriGiam || 0);
    });
  }, [availableVouchers, displayPrice]);

  const handleCopyVoucher = async (code) => {
    const ok = await copyTextToClipboard(code);
    setCopiedVoucherCode(code);
    if (ok) {
      toast.success(`Đã sao chép mã ${code}!`, { id: `copy-pd-${code}`, duration: 2200 });
    } else {
      toast.success(`Mã giảm giá: ${code}`, { id: `copy-pd-${code}`, duration: 2500 });
    }
    setTimeout(() => {
      setCopiedVoucherCode((prev) => (prev === code ? "" : prev));
    }, 2000);
  };

  const saveIntentAndRedirectToLogin = (actionType) => {
    const pendingCart = {
      MaSanPham: product.MaSanPham,
      MaBienThe: selectedVariant?.MaBienThe || null,
      SoLuong: quantity,
      DungLuong: selectedStorage || product?.DungLuong || null,
      MauSac: selectedColor || product?.MauSac || null,
      TenSanPham: product.TenSanPham,
      action: actionType,
      returnUrl: window.location.pathname,
    };
    localStorage.setItem(PENDING_CART_KEY, JSON.stringify(pendingCart));
    sessionStorage.removeItem("cart_action_intent");
    toast("Vui lòng đăng nhập để tiếp tục", { icon: "🔐", id: "login-required", duration: 2500 });
    navigate("/login");
  };

  const handleAddToCart = async () => {
    if (isOutOfStock) {
      toast.error("Tạm hết hàng phiên bản này", { id: "out-of-stock" });
      return;
    }

    const hasStorage = siblingVersions.length === 0 && storageList.length > 0;
    const hasColor = colorOptions.length > 0;
    if ((hasStorage && !selectedStorage) || (hasColor && !selectedColor)) {
      toast.error("Vui lòng chọn Dung lượng và Màu sắc sản phẩm", { id: "variant-required" });
      return;
    }

    if (!isAuthenticated) {
      saveIntentAndRedirectToLogin("add_to_cart");
      return;
    }
    try {
      setAddingToCart(true);
      const payload = {
        MaSanPham: product.MaSanPham,
        MaBienThe: selectedVariant?.MaBienThe || null,
        SoLuong: quantity,
        DungLuong: selectedStorage || product?.DungLuong || "",
        MauSac: selectedColor || product?.MauSac || "",
      };
      const result = await addToCart(payload);
      if (result.success) {
        toast.success(`Đã thêm ${product.TenSanPham} vào giỏ hàng!`, {
          id: `cart-add-${product.MaSanPham}`,
          duration: 3000,
        });
      } else {
        toast.error(result.message || "Không thể thêm vào giỏ hàng.", { id: "cart-error" });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể thêm vào giỏ hàng.", {
        id: "cart-error",
      });
    } finally {
      setAddingToCart(false);
    }
  };

  const handleBuyNow = async () => {
    if (isOutOfStock) {
      toast.error("Tạm hết hàng phiên bản này", { id: "out-of-stock" });
      return;
    }

    const hasStorage = siblingVersions.length === 0 && storageList.length > 0;
    const hasColor = colorOptions.length > 0;
    if ((hasStorage && !selectedStorage) || (hasColor && !selectedColor)) {
      toast.error("Vui lòng chọn Dung lượng và Màu sắc sản phẩm", { id: "variant-required" });
      return;
    }

    if (!isAuthenticated) {
      saveIntentAndRedirectToLogin("buy_now");
      return;
    }
    try {
      setBuyingNow(true);
      const payload = {
        MaSanPham: product.MaSanPham,
        MaBienThe: selectedVariant?.MaBienThe || null,
        SoLuong: quantity,
        DungLuong: selectedStorage || product?.DungLuong || "",
        MauSac: selectedColor || product?.MauSac || "",
      };
      const result = await addToCart(payload);
      if (result.success) {
        navigate("/checkout");
      } else {
        toast.error(result.message || "Không thể xử lý. Vui lòng thử lại.", { id: "buynow-error" });
        setBuyingNow(false);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể xử lý. Vui lòng thử lại.", {
        id: "buynow-error",
      });
      setBuyingNow(false);
    }
  };

  const handleQtyChange = (delta) => {
    setQuantity((prev) => {
      const maxQty = displayStock || 1;
      const next = prev + delta;
      if (next < 1) return 1;
      if (next > maxQty) return maxQty;
      return next;
    });
  };

  if (loading && !product) return <SkeletonLoader />;

  if (error) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="max-w-md w-full text-center space-y-5 p-8 bg-surface-card border border-line rounded-2xl">
            <div className="w-14 h-14 rounded-2xl bg-status-danger-bg border border-status-danger-border flex items-center justify-center mx-auto">
              <AlertCircle className="w-7 h-7 text-status-danger-strong" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold text-ink">Không tìm thấy sản phẩm</h2>
              <p className="text-sm text-ink-muted">{error}</p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="px-4 h-10 bg-surface-subtle hover:bg-surface-hover text-ink-secondary rounded-xl text-sm font-semibold transition-colors cursor-pointer"
              >
                Quay lại
              </button>
              <Link
                to="/products"
                className="px-4 h-10 bg-brand-700 hover:bg-brand-800 text-white rounded-xl text-sm font-semibold inline-flex items-center transition-colors"
              >
                Xem danh mục
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <Navbar />

      {showSpecsModal && (
        <SpecsModal
          specGroups={specGroups}
          productName={product.TenSanPham}
          onClose={() => setShowSpecsModal(false)}
        />
      )}

      <SpecDrawer
        isOpen={showSpecDrawer}
        onClose={() => setShowSpecDrawer(false)}
        specGroups={specGroups}
        productName={product.TenSanPham}
        productImage={mainDisplayImage || product.Anh}
      />

      <main
        className={`flex-1 w-full mx-auto max-w-7xl px-4 sm:px-6 pt-5 pb-14 space-y-10 transition-opacity duration-200 ${
          loading ? "opacity-60 pointer-events-none" : "opacity-100"
        }`}
      >
        {/* ── Breadcrumb ── */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-muted flex-wrap">
          <Link to="/" className="hover:text-brand-700 transition-colors inline-flex items-center gap-1 font-medium">
            <Home className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Trang chủ</span>
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
          <Link to="/products" className="hover:text-brand-700 transition-colors font-medium">
            Sản phẩm
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
          <span className="text-ink font-semibold truncate max-w-[240px] sm:max-w-md">
            {product.TenSanPham}
          </span>
        </nav>

        {/* ═══════════════════════════════════════
            DIV 1 - THÔNG TIN CHÍNH
        ═══════════════════════════════════════ */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Cột Trái (6/12): Thư viện ảnh + Quick Specs */}
          <div className="lg:col-span-6 lg:sticky lg:top-24 self-start space-y-4">
            {/* Ảnh chính */}
            <div
              className="relative w-full aspect-square rounded-2xl overflow-hidden bg-white border border-line flex items-center justify-center group cursor-zoom-in"
              onClick={() => setZoomActive((z) => !z)}
            >
              {mainDisplayImage && !mainImageError ? (
                <img
                  src={mainDisplayImage}
                  alt={activeColor ? `${product.TenSanPham} - ${activeColor}` : product.TenSanPham}
                  className={`w-full h-full object-contain p-8 sm:p-10 ${
                    imageSlidePhase === "enter-from-right"
                      ? "transition-none opacity-0 translate-x-10"
                      : imageSlidePhase === "enter-from-left"
                        ? "transition-none opacity-0 -translate-x-10"
                        : imageSlidePhase === "exit-left"
                          ? "transition-all duration-300 ease-smooth opacity-0 -translate-x-8"
                          : imageSlidePhase === "exit-right"
                            ? "transition-all duration-300 ease-smooth opacity-0 translate-x-8"
                            : `transition-all duration-500 ease-smooth opacity-100 translate-x-0 ${
                                zoomActive ? "scale-125" : "scale-100 group-hover:scale-[1.03]"
                              }`
                  }`}
                  onError={() => {
                    setMainImageError(true);
                    setImageSlidePhase("idle");
                  }}
                />
              ) : (
                <PackageCheck className="w-20 h-20 text-line-strong" aria-hidden="true" />
              )}

              {/* Zoom Hint */}
              <div className="absolute bottom-3.5 right-3.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-ink/70 text-[11px] font-semibold text-white opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                {zoomActive ? (
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{zoomActive ? "Thu nhỏ" : "Phóng to"}</span>
              </div>
            </div>

            {/* Thông số kỹ thuật tóm tắt — 3 cột (Màn hình | Camera | RAM) */}
            {(quickSpecs.length > 0 || specGroups.length > 0) && (
              <div className="bg-surface-card rounded-2xl border border-line overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-line-subtle">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                    <h2 className="font-display text-sm font-bold text-ink">Thông số nổi bật</h2>
                  </div>
                  {specGroups.length > 0 && (
                    <button
                      type="button"
                      id="btn-view-all-specs"
                      onClick={() => setShowSpecDrawer(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-700 text-brand-700 hover:text-white border border-brand-200 hover:border-brand-700 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <span>Xem tất cả thông số</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {quickSpecs.length > 0 && (
                  <div
                    className={`grid grid-cols-1 gap-px bg-line-subtle ${
                      quickSpecs.length === 2
                        ? "sm:grid-cols-2"
                        : quickSpecs.length >= 3
                          ? "sm:grid-cols-3"
                          : ""
                    }`}
                  >
                    {quickSpecs.map((spec) => (
                      <div key={spec.key} className="bg-surface-card px-4 py-3.5">
                        <p className="text-[11px] font-medium text-ink-subtle mb-1">{spec.label}</p>
                        <div className="flex items-center gap-1.5">
                          {spec.key === "screen" && (
                            <Monitor className="w-4 h-4 shrink-0 text-brand-700" aria-hidden="true" />
                          )}
                          {spec.key === "camera" && (
                            <Camera className="w-4 h-4 shrink-0 text-brand-700" aria-hidden="true" />
                          )}
                          {spec.key === "ram" && (
                            <MemoryStick className="w-4 h-4 shrink-0 text-brand-700" aria-hidden="true" />
                          )}
                          <p
                            className="text-xs font-bold text-ink truncate"
                            title={spec.value}
                          >
                            {spec.value}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Cột Phải (6/12): Thông tin mua hàng & Biến thể */}
          <div className="lg:col-span-6 space-y-5">
            {/* Tên sản phẩm & Đánh giá */}
            <div className="space-y-2">
              {isOutOfStock && (
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-status-danger-bg text-status-danger-text border border-status-danger-border">
                    <span className="w-1.5 h-1.5 rounded-full bg-status-danger inline-block" />
                    <span>Tạm hết hàng phiên bản này</span>
                  </span>
                </div>
              )}

              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink leading-tight tracking-tight">
                {product.TenSanPham}
              </h1>

              {reviewSummary.total > 0 && reviewSummary.avgRating > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const reviewEl = document.getElementById("product-reviews-section");
                    if (reviewEl) {
                      reviewEl.scrollIntoView({ behavior: "smooth", block: "start" });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-brand-700 transition-colors cursor-pointer"
                >
                  <Star
                    className="w-4 h-4 text-status-warning fill-status-warning shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-bold text-ink tabular-nums">
                    {reviewSummary.avgRating.toFixed(1)}
                  </span>
                  <span className="text-ink-muted">({reviewSummary.total} đánh giá)</span>
                </button>
              )}
            </div>

            {/* Giá bán */}
            <div className="p-5 rounded-2xl bg-surface-card border border-line flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-ink-muted mb-1">Giá bán ưu đãi</p>
                <p className="font-display text-3xl sm:text-4xl font-extrabold text-accent-600 leading-tight tabular-nums tracking-tight">
                  {formatVND(displayPrice)}
                </p>
              </div>
              {isOutOfStock && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-danger-bg text-status-danger-text border border-status-danger-border">
                  <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tạm hết hàng</span>
                </span>
              )}
            </div>

            {/* Chọn Dung lượng */}
            {siblingVersions.length > 0 ? (
              <div className="space-y-2.5" id="product-storage-selector">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold text-ink">Phiên bản dung lượng</h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {siblingVersions.map((version) => {
                    const isSelected = Number(version.MaSanPham) === Number(product.MaSanPham);
                    const label = version.DungLuong || version.TenSanPham;
                    return (
                      <button
                        key={version.MaSanPham}
                        type="button"
                        onClick={() => handleSelectSiblingVersion(version)}
                        className={`relative flex flex-col items-center justify-center px-3 py-2.5 rounded-xl border-2 text-center transition-colors overflow-hidden cursor-pointer ${
                          isSelected
                            ? "border-brand-700 bg-brand-50/70"
                            : "border-line bg-surface-card hover:border-brand-300"
                        }`}
                      >
                        {isSelected && (
                          <span className="absolute top-0 right-0 w-5 h-5 bg-brand-700 text-white rounded-bl-lg flex items-center justify-center">
                            <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                          </span>
                        )}
                        <span
                          className={`font-display text-sm font-bold leading-snug ${
                            isSelected ? "text-brand-700" : "text-ink"
                          }`}
                        >
                          {label}
                        </span>
                        <span className="text-xs font-medium mt-0.5 tabular-nums text-ink-muted">
                          {formatVND(version.Gia)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : storageList.length > 0 ? (
              <div className="space-y-2.5" id="product-storage-selector">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold text-ink">Phiên bản dung lượng</h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {storageList.map((rom) => {
                    const isSelected = normalizeAttr(activeStorage) === normalizeAttr(rom);
                    const { minPrice } = getStorageMeta(rom);
                    return (
                      <button
                        key={rom}
                        type="button"
                        onClick={() => handleSelectStorage(rom)}
                        className={`relative flex flex-col items-center justify-center px-3 py-2.5 rounded-xl border-2 text-center transition-colors overflow-hidden cursor-pointer ${
                          isSelected
                            ? "border-brand-700 bg-brand-50/70"
                            : "border-line bg-surface-card hover:border-brand-300"
                        }`}
                      >
                        {isSelected && (
                          <span className="absolute top-0 right-0 w-5 h-5 bg-brand-700 text-white rounded-bl-lg flex items-center justify-center">
                            <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                          </span>
                        )}
                        <span
                          className={`font-display text-sm font-bold leading-snug ${
                            isSelected ? "text-brand-700" : "text-ink"
                          }`}
                        >
                          {rom}
                        </span>
                        {minPrice !== null && (
                          <span className="text-xs font-medium mt-0.5 tabular-nums text-ink-muted">
                            {formatVND(minPrice)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Chọn Màu sắc */}
            {colorOptions.length > 0 && (
              <div className="space-y-2.5" id="product-color-selector">
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold text-ink">
                    Màu sắc
                    {activeColor && (
                      <span className="ml-1.5 font-sans font-medium text-ink-muted">
                        · {activeColor}
                      </span>
                    )}
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {colorOptions.map((colorOption) => {
                    const isSelected = normalizeAttr(activeColor) === normalizeAttr(colorOption.name);
                    return (
                      <button
                        key={colorOption.name}
                        type="button"
                        onClick={() => handleSelectColor(colorOption)}
                        className={`relative flex items-center gap-2.5 p-2 rounded-xl border-2 text-left transition-colors overflow-hidden cursor-pointer ${
                          isSelected
                            ? "border-brand-700 bg-brand-50/70"
                            : "border-line bg-surface-card hover:border-brand-300"
                        }`}
                      >
                        {isSelected && (
                          <span className="absolute top-0 right-0 w-5 h-5 bg-brand-700 text-white rounded-bl-lg flex items-center justify-center">
                            <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                          </span>
                        )}
                        <div className="w-10 h-10 rounded-lg bg-white border border-line-subtle flex items-center justify-center overflow-hidden shrink-0 p-1">
                          {colorOption.image ? (
                            <img
                              src={colorOption.image}
                              alt={colorOption.name}
                              className="w-full h-full object-contain"
                              loading="lazy"
                            />
                          ) : (
                            <PackageCheck className="w-5 h-5 text-line-strong" aria-hidden="true" />
                          )}
                        </div>
                        <span
                          className={`text-xs font-bold leading-snug line-clamp-2 pr-3 ${
                            isSelected ? "text-brand-700" : "text-ink"
                          }`}
                        >
                          {colorOption.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Số lượng */}
            <div className="flex items-center gap-4 flex-wrap">
              <span className="text-sm font-semibold text-ink-secondary shrink-0">Số lượng:</span>
              <div className="inline-flex items-center bg-surface-card border border-line-strong rounded-xl overflow-hidden">
                <button
                  type="button"
                  id="btn-qty-decrease"
                  aria-label="Giảm số lượng"
                  onClick={() => handleQtyChange(-1)}
                  disabled={quantity <= 1 || isOutOfStock}
                  className="w-10 h-10 flex items-center justify-center text-ink-secondary hover:text-brand-700 hover:bg-brand-50 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Minus className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="w-12 text-center text-sm font-bold text-ink select-none tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  id="btn-qty-increase"
                  aria-label="Tăng số lượng"
                  onClick={() => handleQtyChange(1)}
                  disabled={quantity >= displayStock || isOutOfStock}
                  className="w-10 h-10 flex items-center justify-center text-ink-secondary hover:text-brand-700 hover:bg-brand-50 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              {isOutOfStock && (
                <span className="text-xs text-status-danger-text font-semibold">
                  Phiên bản này hiện đã hết hàng
                </span>
              )}
            </div>

            {/* CTA Buttons — 2 cột cân xứng (h-12, whitespace-nowrap) + hàng tiện ích phụ */}
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-2 gap-3">
                <button
                  id="btn-add-to-cart"
                  type="button"
                  onClick={handleAddToCart}
                  disabled={isOutOfStock || addingToCart || buyingNow}
                  className={`flex items-center justify-center gap-2 h-12 px-3 sm:px-5 rounded-xl font-display text-sm font-bold whitespace-nowrap transition-all duration-300 ease-smooth border cursor-pointer ${
                    isOutOfStock
                      ? "bg-surface-subtle border-line text-ink-subtle cursor-not-allowed"
                      : "bg-brand-50/70 hover:bg-brand-50 border-brand-300 hover:border-brand-500 text-brand-700 active:scale-[0.98]"
                  } disabled:opacity-65 disabled:cursor-not-allowed`}
                >
                  {addingToCart ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                  ) : isOutOfStock ? (
                    <AlertCircle className="w-4 h-4 shrink-0 text-status-danger" aria-hidden="true" />
                  ) : (
                    <ShoppingCart className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="whitespace-nowrap">
                    {isOutOfStock
                      ? "Hết hàng"
                      : addingToCart
                        ? "Đang thêm..."
                        : "Thêm vào giỏ"}
                  </span>
                </button>

                <button
                  id="btn-buy-now"
                  type="button"
                  onClick={handleBuyNow}
                  disabled={isOutOfStock || addingToCart || buyingNow}
                  className={`flex items-center justify-center gap-2 h-12 px-3 sm:px-5 rounded-xl font-display text-sm font-bold whitespace-nowrap transition-all duration-300 ease-smooth cursor-pointer ${
                    isOutOfStock
                      ? "bg-surface-subtle border border-line text-ink-subtle cursor-not-allowed"
                      : "bg-brand-700 hover:bg-brand-800 active:bg-brand-900 active:scale-[0.98] text-white"
                  } disabled:opacity-65 disabled:cursor-not-allowed`}
                >
                  {buyingNow ? (
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                  ) : (
                    <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="whitespace-nowrap">
                    {buyingNow ? "Đang xử lý..." : "Mua ngay"}
                  </span>
                  {!isOutOfStock && !buyingNow && (
                    <ArrowRight className="w-4 h-4 shrink-0 hidden sm:inline" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  id="btn-wishlist-detail"
                  onClick={() => product && toggleWishlist(product)}
                  className={`h-10 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-semibold whitespace-nowrap transition-all duration-300 ease-smooth cursor-pointer ${
                    isFavorite
                      ? "bg-status-danger-bg border-status-danger-border text-status-danger"
                      : "bg-surface-card border-line hover:border-status-danger-border text-ink-secondary hover:text-status-danger"
                  }`}
                  title={isFavorite ? "Đã yêu thích (Click để bỏ)" : "Thêm vào yêu thích"}
                  aria-label="Yêu thích"
                  aria-pressed={isFavorite}
                >
                  <Heart
                    key={isFavorite ? "liked" : "unliked"}
                    aria-hidden="true"
                    className={`w-4 h-4 shrink-0 ${
                      isFavorite ? "fill-status-danger animate-tiktok-heart" : ""
                    }`}
                  />
                  <span>{isFavorite ? "Đã yêu thích" : "Yêu thích"}</span>
                </button>

                <button
                  type="button"
                  id="btn-compare-detail"
                  onClick={() => product && toggleCompare(product)}
                  className={`h-10 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-semibold whitespace-nowrap transition-all duration-300 ease-smooth cursor-pointer ${
                    product && isInCompare(product.MaSanPham)
                      ? "bg-brand-50 border-brand-400 text-brand-700"
                      : "bg-surface-card border-line hover:border-brand-300 text-ink-secondary hover:text-brand-700"
                  }`}
                  title={
                    product && isInCompare(product.MaSanPham)
                      ? "Đã thêm vào so sánh (Click để bỏ)"
                      : "Thêm vào so sánh"
                  }
                  aria-label="So sánh sản phẩm"
                >
                  <ArrowLeftRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {product && isInCompare(product.MaSanPham) ? "Đã chọn so sánh" : "So sánh máy"}
                  </span>
                </button>
              </div>
            </div>

            {!isAuthenticated && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-status-warning-bg border border-status-warning-border text-xs text-status-warning-text">
                <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Bạn cần{" "}
                  <Link to="/login" className="font-bold underline hover:text-ink transition-colors">
                    đăng nhập
                  </Link>{" "}
                  để thêm vào giỏ hoặc mua ngay. Sản phẩm bạn chọn sẽ được tự động đồng bộ sau khi
                  đăng nhập.
                </span>
              </div>
            )}

            {/* Cam kết dịch vụ (Single segmented grid — no card clutter) */}
            <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
              <div className="grid grid-cols-2 gap-px bg-line-subtle">
                {[
                  { icon: Shield, label: "100% Chính hãng", sub: "Bảo hành chính ngạch", tone: "bg-brand-50 text-brand-700" },
                  { icon: RotateCcw, label: "30 ngày 1 đổi 1", sub: "Lỗi phần cứng NSX", tone: "bg-brand-50 text-brand-700" },
                  { icon: Truck, label: "Giao hàng nhanh", sub: "Kiểm tra khi nhận", tone: "bg-status-success-bg text-status-success-strong" },
                  { icon: CreditCard, label: "Thanh toán đa kênh", sub: "COD, VNPay, ZaloPay", tone: "bg-accent-50 text-accent-700" },
                ].map(({ icon: Icon, label, sub, tone }) => (
                  <div key={label} className="bg-surface-card flex items-center gap-3 p-3.5">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink leading-tight">{label}</p>
                      <p className="text-[11px] text-ink-muted leading-tight mt-0.5 truncate">
                        {sub}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Khối "Ưu đãi & Mã giảm giá khả dụng" */}
            <div
              id="product-vouchers-box"
              className="rounded-2xl bg-surface-card border border-line overflow-hidden"
            >
              <div className="px-4 py-3 bg-accent-50 border-b border-accent-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-accent-600 text-white flex items-center justify-center shrink-0">
                    <Ticket className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-sm font-bold text-ink truncate">
                    Ưu đãi &amp; Mã giảm giá khả dụng
                  </h3>
                </div>
                <Link
                  to="/vouchers"
                  className="inline-flex items-center gap-0.5 text-xs font-bold text-accent-700 hover:underline shrink-0"
                >
                  <span>Kho Voucher</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="divide-y divide-line-subtle">
                {loadingVouchers ? (
                  <div className="p-4 space-y-2.5 animate-pulse">
                    <div className="h-12 bg-surface-subtle rounded-xl" />
                    <div className="h-12 bg-surface-subtle rounded-xl" />
                  </div>
                ) : applicableVouchers.length > 0 ? (
                  <>
                    <div className="divide-y divide-line-subtle max-h-60 overflow-y-auto">
                      {applicableVouchers.slice(0, 4).map((voucher) => {
                        const isFreeShip =
                          voucher.NhomVoucher === "FreeShip" || voucher.LoaiGiam === "freeship";
                        const isCopied = copiedVoucherCode === voucher.Code;

                        const discountSummary = isFreeShip
                          ? voucher.LoaiGiam === "phantram"
                            ? `Giảm ${voucher.GiaTriGiam}% ship${voucher.GiamToiDa ? ` (tối đa ${formatCompactVND(voucher.GiamToiDa)})` : ""}`
                            : Number(voucher.GiaTriGiam) > 0
                              ? `Giảm ${formatVND(voucher.GiaTriGiam)} phí ship`
                              : `Miễn phí vận chuyển${voucher.GiamToiDa ? ` (tối đa ${formatCompactVND(voucher.GiamToiDa)})` : ""}`
                          : voucher.LoaiGiam === "phantram"
                            ? `Giảm ${voucher.GiaTriGiam}%${voucher.GiamToiDa ? ` tối đa ${formatCompactVND(voucher.GiamToiDa)}` : ""}`
                            : `Giảm ngay ${formatVND(voucher.GiaTriGiam)}`;

                        return (
                          <div
                            key={voucher.MaVoucher}
                            className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-canvas transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                  isFreeShip
                                    ? "bg-status-success-bg text-status-success-strong"
                                    : "bg-brand-50 text-brand-700"
                                }`}
                              >
                                {isFreeShip ? (
                                  <Truck className="w-4 h-4" aria-hidden="true" />
                                ) : (
                                  <Tag className="w-4 h-4" aria-hidden="true" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-xs font-bold text-ink bg-surface-subtle px-1.5 py-0.5 rounded border border-line">
                                    {voucher.Code}
                                  </span>
                                  <span
                                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                      isFreeShip
                                        ? "bg-status-success-bg text-status-success-text"
                                        : "bg-brand-50 text-brand-700"
                                    }`}
                                  >
                                    {isFreeShip ? "Freeship" : "Giảm giá"}
                                  </span>
                                </div>
                                <p className="text-xs font-semibold text-ink truncate mt-0.5">
                                  {discountSummary}
                                </p>
                                <p className="text-[11px] text-ink-subtle flex items-center gap-1.5 tabular-nums">
                                  <span>
                                    {Number(voucher.GiaTriToiThieu) > 0
                                      ? `Đơn từ ${formatCompactVND(voucher.GiaTriToiThieu)}`
                                      : "Mọi đơn hàng"}
                                  </span>
                                  {voucher.NgayHetHan && (
                                    <span className="inline-flex items-center gap-0.5">
                                      · <Clock className="w-3 h-3" aria-hidden="true" />{" "}
                                      {formatDateVN(voucher.NgayHetHan)}
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleCopyVoucher(voucher.Code)}
                              className={`shrink-0 inline-flex items-center gap-1 px-3 h-8 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                isCopied
                                  ? "bg-status-success-bg border-status-success-border text-status-success-text"
                                  : "bg-accent-50 border-accent-200 text-accent-700 hover:bg-accent-600 hover:text-white hover:border-accent-600"
                              }`}
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Đã chép</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Sao chép</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {applicableVouchers.length > 4 && (
                      <Link
                        to="/vouchers"
                        className="block text-center text-xs font-semibold text-accent-700 hover:bg-canvas py-2.5 transition-colors"
                      >
                        Xem thêm {applicableVouchers.length - 4} mã ưu đãi khác
                      </Link>
                    )}
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-3 px-4 py-3.5 text-xs text-ink-muted">
                    <span>
                      Hiện chưa có mã giảm giá riêng cho mức giá này. Ghé Kho Voucher để xem thêm ưu
                      đãi.
                    </span>
                    <Link
                      to="/vouchers"
                      className="text-accent-700 font-semibold hover:underline shrink-0"
                    >
                      Xem ngay
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════
            DIV 2 - MÔ TẢ SẢN PHẨM
        ═══════════════════════════════════════ */}
        {product.MoTa && (
          <section className="rounded-2xl bg-surface-card border border-line overflow-hidden">
            <div className="px-6 py-4 border-b border-line-subtle flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
                <Info className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-ink">Mô tả sản phẩm</h2>
                <p className="text-xs text-ink-muted">Thông tin chi tiết từ nhà sản xuất</p>
              </div>
            </div>
            <div className="px-6 py-5 space-y-3.5 text-sm sm:text-[15px] leading-relaxed text-ink-secondary">
              {descriptionBlocks.length > 0 ? (
                descriptionBlocks.map((block, idx) => {
                  if (block.type === "heading") {
                    return (
                      <h3
                        key={idx}
                        className={`font-display text-[15px] sm:text-base font-bold text-ink ${
                          idx > 0 ? "pt-2" : ""
                        }`}
                      >
                        {block.content}
                      </h3>
                    );
                  }
                  if (block.type === "labeled") {
                    return (
                      <p key={idx} className="leading-relaxed">
                        <span className="font-semibold text-ink">{block.label}:</span>{" "}
                        <span>{block.content}</span>
                      </p>
                    );
                  }
                  return (
                    <p key={idx} className="leading-relaxed">
                      {block.content}
                    </p>
                  );
                })
              ) : (
                <p className="whitespace-pre-line leading-relaxed">{product.MoTa}</p>
              )}
            </div>
          </section>
        )}

        {/* ═══════════════════════════════════════
            DIV 2.5 - HỆ THỐNG ĐÁNH GIÁ
        ═══════════════════════════════════════ */}
        <div id="product-reviews-section" className="scroll-mt-24">
          <ReviewSection productId={id} productName={product?.TenSanPham} />
        </div>

        {/* ═══════════════════════════════════════
            DIV 3 - SẢN PHẨM TƯƠNG TỰ
        ═══════════════════════════════════════ */}
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-ink tracking-tight">
                Có thể bạn sẽ thích
              </h2>
              <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
                Các mẫu điện thoại cùng phân khúc tại SmartZone
              </p>
            </div>
            <Link
              to="/products"
              className="text-xs sm:text-sm font-semibold text-brand-700 hover:underline inline-flex items-center gap-1 shrink-0"
            >
              <span>Xem tất cả</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          {loadingSuggested ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {[...Array(4)].map((_, i) => (
                <div
                  key={i}
                  className="animate-pulse space-y-3 bg-surface-card rounded-2xl p-4 border border-line"
                >
                  <div className="w-full aspect-square bg-surface-subtle rounded-xl" />
                  <div className="h-4 bg-surface-subtle rounded w-3/4" />
                  <div className="h-5 bg-surface-subtle rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : suggestedProducts.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {suggestedProducts.map((item) => (
                <ProductCard key={item.MaSanPham} product={item} />
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-ink-subtle text-sm">
              Không có sản phẩm gợi ý.
            </div>
          )}
        </section>
      </main>

      {/* Thanh hành động cố định dưới màn hình trên Mobile */}
      <div className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-surface-card/95 backdrop-blur-md border-t border-line px-4 py-2.5 shadow-sticky-bar">
        <div className="grid grid-cols-2 gap-2.5 max-w-lg mx-auto">
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={isOutOfStock || addingToCart || buyingNow}
            className={`flex items-center justify-center gap-2 h-12 px-3 rounded-xl font-display text-sm font-bold whitespace-nowrap transition-all duration-300 ease-smooth border cursor-pointer ${
              isOutOfStock
                ? "bg-surface-subtle border-line text-ink-subtle cursor-not-allowed"
                : "bg-brand-50/70 hover:bg-brand-50 border-brand-300 text-brand-700 active:scale-[0.98]"
            } disabled:opacity-65 disabled:cursor-not-allowed`}
          >
            {addingToCart ? (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <ShoppingCart className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">
              {isOutOfStock ? "Hết hàng" : addingToCart ? "Đang thêm..." : "Thêm vào giỏ"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleBuyNow}
            disabled={isOutOfStock || addingToCart || buyingNow}
            className={`flex items-center justify-center gap-2 h-12 px-3 rounded-xl font-display text-sm font-bold whitespace-nowrap transition-all duration-300 ease-smooth cursor-pointer ${
              isOutOfStock
                ? "bg-surface-subtle border border-line text-ink-subtle cursor-not-allowed"
                : "bg-brand-700 hover:bg-brand-800 active:scale-[0.98] text-white"
            } disabled:opacity-65 disabled:cursor-not-allowed`}
          >
            {buyingNow ? (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">{buyingNow ? "Đang xử lý..." : "Mua ngay"}</span>
          </button>
        </div>
      </div>

      <div className="pb-20 md:pb-0">
        <Footer />
      </div>
    </div>
  );
};

export default ProductDetailPage;
