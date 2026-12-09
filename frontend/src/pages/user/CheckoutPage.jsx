import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Home,
  ChevronRight,
  ChevronDown,
  Lock,
  Check,
  User,
  Phone,
  MapPin,
  Store,
  Truck,
  Wallet,
  Banknote,
  CreditCard,
  ShoppingBag,
  Smartphone,
  Ticket,
  Tag,
  X,
  ShieldCheck,
  Headphones,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import MultiVoucherDrawer from '../../components/user/MultiVoucherDrawer';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { ORDER_STATUS, notifyOrderStatusChanged } from '../../utils/orderSync';

const formatVND = (price) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price || 0);

const isFreeShipObj = (v) =>
  Boolean(v && (v.NhomVoucher === 'FreeShip' || String(v.LoaiGiam || '').toLowerCase() === 'freeship'));

const STORE_PICKUP_ADDRESS =
  'Nhận tại cửa hàng SmartZone (123 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh)';

const SHIPPING_FEE_TABLE = {
  PICKUP: 0,
  STANDARD_HCM_INNER: 15000,
  STANDARD_HCM_OUTER: 25000,
  STANDARD_OTHER: 35000,
  EXPRESS_HCM_INNER: 35000,
};

const normalizeAddrText = (value) => {
  if (!value) return '';
  return String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
};

const isHCMProvinceText = (value) => {
  const norm = normalizeAddrText(value);
  if (!norm) return false;
  if (norm === '202' || norm === '79') return true;
  if (
    ['ho chi minh', 'tp hcm', 'tp.hcm', 'tp. hcm', 'tphcm', 'sai gon', 'saigon'].some((kw) =>
      norm.includes(kw)
    )
  ) {
    return true;
  }
  return /(^|[\s,.-])hcm($|[\s,.-])/.test(norm);
};

const isHCMOuterDistrictText = (value) => {
  const norm = normalizeAddrText(value);
  if (!norm) return false;
  if (['1460', '1462', '1463', '1464', '1465'].includes(norm)) return true;
  return ['binh chanh', 'can gio', 'cu chi', 'hoc mon', 'nha be', 'ngoai thanh'].some((kw) =>
    norm.includes(kw)
  );
};

const detectShippingZone = (address, province = '', district = '') => {
  const provinceCheck = province || address || '';
  const districtCheck = district || address || '';
  if (!provinceCheck.trim()) return null;
  if (!isHCMProvinceText(provinceCheck)) return 'other_province';
  if (isHCMOuterDistrictText(districtCheck)) return 'hcm_outer';
  return 'hcm_inner';
};

const getStandardFeeForZone = (zone) => {
  if (zone === 'hcm_inner') return SHIPPING_FEE_TABLE.STANDARD_HCM_INNER;
  if (zone === 'hcm_outer') return SHIPPING_FEE_TABLE.STANDARD_HCM_OUTER;
  if (zone === 'other_province') return SHIPPING_FEE_TABLE.STANDARD_OTHER;
  return null;
};

const getShippingMethodLabel = (method) => {
  if (method === 'pickup') return 'Nhận tại cửa hàng';
  if (method === 'express') return 'Giao hỏa tốc 2H';
  return 'Giao hàng tiêu chuẩn';
};

const ZaloPayLogo = ({ className = 'h-6 w-auto' }) => (
  <svg
    viewBox="0 0 130 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="Logo ZaloPay"
  >
    <rect x="1" y="2" width="32" height="32" rx="8" fill="#0068FF" />
    <path
      d="M10 11H24L12 24H24"
      stroke="#FFFFFF"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="23" cy="11.5" r="1.5" fill="#00BA51" />
    <text
      x="39"
      y="24"
      fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      fontSize="18"
      fontWeight="800"
      fill="#0068FF"
      letterSpacing="-0.5"
    >
      Zalo
    </text>
    <text
      x="80"
      y="24"
      fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      fontSize="18"
      fontWeight="800"
      fill="#00BA51"
      letterSpacing="-0.5"
    >
      Pay
    </text>
  </svg>
);

const CheckoutPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { clearCart, setCartItems } = useCart();

  const initialItems = location.state?.items || location.state?.selectedCartItems || null;
  const legacyVoucher = location.state?.voucher || null;
  const initialMultiVouchers = location.state?.vouchers || null;

  const initialGiamGiaDon =
    initialMultiVouchers?.giamGiaDon ||
    (legacyVoucher && !isFreeShipObj(legacyVoucher) ? legacyVoucher : null);
  const initialFreeShip =
    initialMultiVouchers?.freeShip ||
    (legacyVoucher && isFreeShipObj(legacyVoucher) ? legacyVoucher : null);

  const [items, setItems] = useState(initialItems || []);
  const [loadingCart, setLoadingCart] = useState(!initialItems);

  const [appliedGiamGiaDon, setAppliedGiamGiaDon] = useState(initialGiamGiaDon);
  const [appliedFreeShip, setAppliedFreeShip] = useState(initialFreeShip);
  const [soTienGiamDon, setSoTienGiamDon] = useState(
    Number(location.state?.voucherResult?.soTienGiamDon) || 0
  );
  const [soTienGiamShip, setSoTienGiamShip] = useState(
    Number(location.state?.voucherResult?.soTienGiamShip) || 0
  );
  const [availableVouchers, setAvailableVouchers] = useState([]);
  const [voucherDrawerOpen, setVoucherDrawerOpen] = useState(false);

  const [formData, setFormData] = useState({
    fullName: user?.TaiKhoan || user?.HoTen || user?.TenNguoiDung || '',
    phone: user?.SoDienThoai || '',
    address: user?.DiaChi || '',
    note: '',
  });

  const [formErrors, setFormErrors] = useState({});

  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        fullName: prev.fullName || user.TaiKhoan || user.HoTen || user.TenNguoiDung || '',
        phone: prev.phone || user.SoDienThoai || '',
        address: prev.address || user.DiaChi || '',
      }));
    }
  }, [user]);

  const [addresses, setAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');

  useEffect(() => {
    let isMounted = true;
    const fetchAddresses = async () => {
      try {
        setLoadingAddresses(true);
        const res = await api.get('/addresses');
        if (isMounted && res.data?.success) {
          const list = res.data.data || [];
          setAddresses(list);

          const defaultAddr = list.find((a) => a.LaMacDinh);
          if (defaultAddr && !selectedAddressId) {
            setSelectedAddressId(String(defaultAddr.MaDiaChi));
            setSelectedProvince(defaultAddr.TinhThanh || '');
            setSelectedDistrict(defaultAddr.QuanHuyen || '');
            const addressParts = [
              defaultAddr.DiaChiNha,
              defaultAddr.PhuongXa,
              defaultAddr.QuanHuyen,
              defaultAddr.TinhThanh,
            ].filter((part) => part && String(part).trim() !== '');
            const fullAddress = addressParts.join(', ');

            setFormData((prev) => ({
              ...prev,
              fullName:
                prev.fullName || user?.TaiKhoan || user?.HoTen || defaultAddr.TaiKhoan || '',
              phone: prev.phone || defaultAddr.SoDienThoai || user?.SoDienThoai || '',
              address: prev.address || fullAddress,
            }));
          }
        }
      } catch (err) {
        console.error('Lỗi khi tải danh sách sổ địa chỉ:', err);
      } finally {
        if (isMounted) setLoadingAddresses(false);
      }
    };

    if (user) {
      fetchAddresses();
    }
    return () => {
      isMounted = false;
    };
  }, [user]);

  const handleAddressSelect = (e) => {
    const addressId = e.target.value;
    setSelectedAddressId(addressId);
    if (!addressId) return;

    const selectedAddr = addresses.find((addr) => String(addr.MaDiaChi) === String(addressId));
    if (selectedAddr) {
      const recipientName = user?.TaiKhoan || user?.HoTen || selectedAddr.TaiKhoan || '';
      const recipientPhone = selectedAddr.SoDienThoai || user?.SoDienThoai || '';
      const addressParts = [
        selectedAddr.DiaChiNha,
        selectedAddr.PhuongXa,
        selectedAddr.QuanHuyen,
        selectedAddr.TinhThanh,
      ].filter((part) => part && String(part).trim() !== '');
      const fullAddress = addressParts.join(', ');

      setSelectedProvince(selectedAddr.TinhThanh || '');
      setSelectedDistrict(selectedAddr.QuanHuyen || '');

      setFormData((prev) => ({
        ...prev,
        fullName: recipientName || prev.fullName,
        phone: recipientPhone || prev.phone,
        address: fullAddress,
      }));

      setFormErrors((prev) => ({
        ...prev,
        ...(recipientName ? { fullName: null } : {}),
        ...(recipientPhone ? { phone: null } : {}),
        ...(fullAddress ? { address: null } : {}),
      }));
    }
  };

  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [shippingMethod, setShippingMethod] = useState('standard');
  const [shippingFee, setShippingFee] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!initialItems) {
      let isMounted = true;
      const fetchCart = async () => {
        setLoadingCart(true);
        try {
          const res = await api.get('/cart');
          if (isMounted) {
            const raw = res.data?.data;
            const fetched = Array.isArray(raw) ? raw : raw?.items || [];
            setItems(fetched);
          }
        } catch (err) {
          console.error('Lỗi khi tải giỏ hàng:', err);
          toast.error('Không thể tải giỏ hàng. Vui lòng thử lại.');
        } finally {
          if (isMounted) setLoadingCart(false);
        }
      };
      fetchCart();
      return () => {
        isMounted = false;
      };
    }
    return undefined;
  }, [initialItems]);

  useEffect(() => {
    let isMounted = true;
    const fetchAvailable = async () => {
      try {
        const res = await api.get('/vouchers/available');
        if (isMounted && res.data?.success && res.data?.data) {
          const list = Array.isArray(res.data.data.all)
            ? res.data.data.all
            : [
                ...(Array.isArray(res.data.data.giamGiaDon) ? res.data.data.giamGiaDon : []),
                ...(Array.isArray(res.data.data.freeShip) ? res.data.data.freeShip : []),
              ];
          setAvailableVouchers(list);
          return;
        }
      } catch {
        // Fallback sang /vouchers/active
      }
      try {
        const res = await api.get('/vouchers/active');
        if (isMounted && res.data?.success) {
          setAvailableVouchers(res.data.data || []);
        }
      } catch {
        // ignore
      }
    };
    fetchAvailable();
    return () => {
      isMounted = false;
    };
  }, []);

  const subtotal = useMemo(() => {
    return items.reduce((sum, item) => {
      const price = Number(item.Gia || item.DonGia || 0);
      const qty = Number(item.SoLuong || 1);
      return sum + price * qty;
    }, 0);
  }, [items]);

  const shippingZone = useMemo(
    () => detectShippingZone(formData.address, selectedProvince, selectedDistrict),
    [formData.address, selectedProvince, selectedDistrict]
  );
  const isExpressAvailable = shippingZone === 'hcm_inner';
  const standardFeePreview = getStandardFeeForZone(shippingZone);

  useEffect(() => {
    if (shippingMethod === 'express' && !isExpressAvailable) {
      setShippingMethod('standard');
    }
  }, [shippingMethod, isExpressAvailable]);

  useEffect(() => {
    if (shippingMethod === 'pickup') {
      setShippingFee(SHIPPING_FEE_TABLE.PICKUP);
      return undefined;
    }

    const trimmedAddr = formData.address.trim();
    if (!trimmedAddr && !selectedProvince) {
      setShippingFee(null);
      return undefined;
    }

    const immediateFee =
      shippingMethod === 'express' && isExpressAvailable
        ? SHIPPING_FEE_TABLE.EXPRESS_HCM_INNER
        : getStandardFeeForZone(shippingZone);
    setShippingFee(immediateFee);

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await api.post('/shipping/calculate', {
          province: selectedProvince || undefined,
          district: selectedDistrict || undefined,
          address: trimmedAddr,
          shippingMethod,
          order_subtotal: subtotal,
        });
        if (!cancelled && res.data?.success && res.data?.data) {
          const apiFee = Number(res.data.data.shipping_fee);
          if (!Number.isNaN(apiFee) && apiFee >= 0) {
            setShippingFee(apiFee);
          }
        }
      } catch {
        // Giữ giá trị tính theo biểu phí chuẩn ở client
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    shippingMethod,
    formData.address,
    selectedProvince,
    selectedDistrict,
    shippingZone,
    isExpressAvailable,
    subtotal,
  ]);

  const handleApplyMultiResult = useCallback((data) => {
    setSoTienGiamDon(Number(data?.soTienGiamDon) || 0);
    setSoTienGiamShip(Number(data?.soTienGiamShip) || 0);
    setAppliedGiamGiaDon(data?.vouchers?.giamGiaDon || null);
    setAppliedFreeShip(data?.vouchers?.freeShip || null);
  }, []);

  const orderCodeKey =
    appliedGiamGiaDon?.Code || appliedGiamGiaDon?.MaCode || appliedGiamGiaDon?.code || '';
  const shipCodeKey =
    appliedFreeShip?.Code || appliedFreeShip?.MaCode || appliedFreeShip?.code || '';

  useEffect(() => {
    const activeCodes = [orderCodeKey, shipCodeKey].filter(Boolean);
    if (activeCodes.length === 0) {
      setSoTienGiamDon(0);
      setSoTienGiamShip(0);
      return undefined;
    }
    if (subtotal <= 0) return undefined;

    let cancelled = false;
    const recalculate = async () => {
      try {
        const res = await api.post('/vouchers/apply-multi', {
          codes: activeCodes,
          tongTienHang: subtotal,
          phiShip: shippingFee ?? 0,
        });
        if (!cancelled && res.data?.success && res.data.data) {
          handleApplyMultiResult(res.data.data);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Lỗi đồng bộ đa voucher tại checkout:', err);
          const validCodes = [];
          if (appliedGiamGiaDon && subtotal >= Number(appliedGiamGiaDon.GiaTriToiThieu || 0)) {
            validCodes.push(orderCodeKey);
          } else if (appliedGiamGiaDon) {
            setAppliedGiamGiaDon(null);
            setSoTienGiamDon(0);
          }
          if (appliedFreeShip && subtotal >= Number(appliedFreeShip.GiaTriToiThieu || 0)) {
            validCodes.push(shipCodeKey);
          } else if (appliedFreeShip) {
            setAppliedFreeShip(null);
            setSoTienGiamShip(0);
          }
          if (validCodes.length > 0 && validCodes.length < activeCodes.length) {
            try {
              const retryRes = await api.post('/vouchers/apply-multi', {
                codes: validCodes,
                tongTienHang: subtotal,
                phiShip: shippingFee ?? 0,
              });
              if (!cancelled && retryRes.data?.success && retryRes.data.data) {
                handleApplyMultiResult(retryRes.data.data);
              }
            } catch {
              // ignore
            }
          }
        }
      }
    };

    recalculate();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal, shippingFee, orderCodeKey, shipCodeKey]);

  const totalDiscount = soTienGiamDon + soTienGiamShip;
  const appliedCount = (appliedGiamGiaDon ? 1 : 0) + (appliedFreeShip ? 1 : 0);

  const totalAmount = useMemo(() => {
    return Math.max(0, subtotal + (shippingFee ?? 0) - totalDiscount);
  }, [subtotal, shippingFee, totalDiscount]);

  const handleRemoveSingleVoucher = (group) => {
    if (group === 'GiamGiaDon') {
      setAppliedGiamGiaDon(null);
      setSoTienGiamDon(0);
      toast.success('Đã gỡ mã giảm giá đơn hàng.');
    } else {
      setAppliedFreeShip(null);
      setSoTienGiamShip(0);
      toast.success('Đã gỡ mã miễn phí vận chuyển.');
    }
  };

  const validateForm = () => {
    const errors = {};

    if (!formData.fullName.trim()) {
      errors.fullName = 'Vui lòng nhập họ và tên khách hàng';
    } else if (formData.fullName.trim().length < 2) {
      errors.fullName = 'Họ và tên phải có ít nhất 2 ký tự';
    }

    const phoneRegex = /(0[3|5|7|8|9])+([0-9]{8})\b/;
    if (!formData.phone.trim()) {
      errors.phone = 'Vui lòng nhập số điện thoại liên hệ';
    } else if (!phoneRegex.test(formData.phone.trim())) {
      errors.phone = 'Số điện thoại không hợp lệ (10 chữ số, bắt đầu bằng 03, 05, 07, 08, 09)';
    }

    if (shippingMethod !== 'pickup') {
      if (!formData.address.trim()) {
        errors.address = 'Vui lòng nhập số nhà, tên đường / địa chỉ giao hàng';
      } else if (formData.address.trim().length < 5) {
        errors.address = 'Địa chỉ cần cụ thể hơn (tối thiểu 5 ký tự)';
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleInputChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (field === 'address') {
      setSelectedAddressId('');
      setSelectedProvince('');
      setSelectedDistrict('');
    }
    if (formErrors[field]) {
      setFormErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  const handleCreateOrder = async (e) => {
    e?.preventDefault();
    if (isSubmitting) return;

    if (items.length === 0) {
      toast.error('Không có sản phẩm nào để đặt hàng!');
      return;
    }

    const isValid = validateForm();
    if (!isValid) {
      toast.error('Vui lòng kiểm tra lại thông tin nhận hàng.');
      return;
    }

    setIsSubmitting(true);

    try {
      const fullAddressString =
        shippingMethod === 'pickup' ? STORE_PICKUP_ADDRESS : formData.address.trim();
      const activeVoucherCodes = [orderCodeKey, shipCodeKey].filter(Boolean);
      const finalPhiShip = shippingFee ?? 0;
      const shippingMethodLabel = getShippingMethodLabel(shippingMethod);

      const orderPayload = {
        TenNguoiNhan: formData.fullName.trim(),
        receiver_name: formData.fullName.trim(),
        SoDienThoai: formData.phone.trim(),
        phone: formData.phone.trim(),
        DiaChiGiaoHang: fullAddressString,
        shipping_address: fullAddressString,
        province: selectedProvince || null,
        district: selectedDistrict || null,
        GhiChu: formData.note.trim() || null,
        voucherCodes: activeVoucherCodes,
        giamGiaDonCode: orderCodeKey || null,
        freeShipCode: shipCodeKey || null,
        MaVoucher: orderCodeKey || shipCodeKey || null,
        phiShip: finalPhiShip,
        shippingFee: finalPhiShip,
        shippingMethod: shippingMethod,
        shipping_method: shippingMethodLabel,
        paymentMethod: paymentMethod,
        payment_method: paymentMethod,
        TrangThaiDonHang:
          paymentMethod === 'COD' ? ORDER_STATUS.CHO_XAC_NHAN : ORDER_STATUS.CHO_THANH_TOAN,
        items: items.map((it) => ({
          MaSanPham: it.MaSanPham,
          MaBienThe: it.MaBienThe || null,
          SoLuong: it.SoLuong,
          DonGia: it.DonGia || it.Gia,
          DungLuong: it.DungLuong || null,
          MauSac: it.MauSac || null,
          MaGioHang: it.MaGioHang || null,
        })),
        cart_item_ids: items.filter((it) => it.MaGioHang).map((it) => it.MaGioHang),
      };

      const response = await api.post('/orders', orderPayload);

      if (response.data && response.data.success) {
        const orderData = response.data.data;
        const newOrderId = orderData?.MaDonHang;
        const payAmount =
          Number(orderData?.TongTien) > 0 ? Number(orderData.TongTien) : totalAmount;

        notifyOrderStatusChanged({
          orderId: newOrderId,
          status:
            orderData?.TrangThaiDonHang ||
            (paymentMethod === 'COD' ? ORDER_STATUS.CHO_XAC_NHAN : ORDER_STATUS.CHO_THANH_TOAN),
          source: 'checkout',
        });

        if (typeof clearCart === 'function') {
          clearCart();
        }
        if (typeof setCartItems === 'function') {
          setCartItems([]);
        }

        if (paymentMethod === 'VNPAY') {
          toast.loading('Đang chuyển hướng tới cổng thanh toán VNPay...', { id: 'redirect-pay' });
          try {
            const vnpRes = await api.post('/payment/create-vnpay', {
              orderId: newOrderId,
              amount: payAmount,
              orderInfo: `Thanh toan don hang #${newOrderId}`,
            });
            const payUrl =
              vnpRes.data?.payUrl ||
              vnpRes.data?.paymentUrl ||
              vnpRes.data?.data?.payUrl ||
              vnpRes.data?.url;
            if (payUrl) {
              window.location.href = payUrl;
              return;
            } else {
              throw new Error('Không nhận được đường dẫn thanh toán từ cổng VNPay');
            }
          } catch (vnpErr) {
            toast.dismiss('redirect-pay');
            throw new Error(
              vnpErr.response?.data?.message ||
                vnpErr.message ||
                'Không thể tạo liên kết thanh toán VNPay'
            );
          }
        }

        if (paymentMethod === 'ZALOPAY') {
          toast.loading('Đang chuyển hướng tới cổng thanh toán ZaloPay...', { id: 'redirect-pay' });
          try {
            const zalopayRes = await api.post('/payment/create-zalopay', {
              orderId: newOrderId,
              amount: payAmount,
              orderInfo: `Thanh toan don hang #${newOrderId}`,
            });
            toast.dismiss('redirect-pay');
            const payUrl =
              zalopayRes.data?.payUrl ||
              zalopayRes.data?.order_url ||
              zalopayRes.data?.data?.payUrl;
            if (zalopayRes.data && zalopayRes.data.success && payUrl) {
              window.location.href = payUrl;
              return;
            } else {
              toast.error(zalopayRes.data?.message || 'Không thể tạo link thanh toán ZaloPay');
              setIsSubmitting(false);
              return;
            }
          } catch (zalopayErr) {
            toast.dismiss('redirect-pay');
            throw new Error(
              zalopayErr.response?.data?.message ||
                zalopayErr.message ||
                'Không thể tạo liên kết thanh toán ZaloPay'
            );
          }
        }

        await new Promise((r) => setTimeout(r, 600));

        toast.success('Đặt hàng thành công!');
        navigate('/checkout/success', {
          replace: true,
          state: {
            orderData: response.data.data,
            orderSummary: {
              items,
              subtotal,
              shippingFee: Number(orderData?.PhiShip ?? finalPhiShip),
              shippingMethod: shippingMethodLabel,
              discount: Number(orderData?.SoTienGiam ?? totalDiscount),
              productDiscount: Number(orderData?.soTienGiamDon ?? soTienGiamDon),
              shippingDiscount: Number(orderData?.soTienGiamShip ?? soTienGiamShip),
              appliedVouchers: orderData?.appliedVouchers || [],
              total: payAmount,
              paymentMethod: 'COD (Thanh toán khi nhận hàng)',
              formData: { ...formData, fullAddress: fullAddressString },
            },
          },
        });
      } else {
        throw new Error(response.data?.message || 'Không thể tạo đơn hàng');
      }
    } catch (err) {
      console.error('Lỗi khi đặt hàng:', err);
      const errorMessage =
        err.response?.data?.message || err.message || 'Đặt hàng thất bại. Vui lòng kiểm tra lại!';
      toast.error(errorMessage, { duration: 4500 });
      setIsSubmitting(false);
    }
  };

  if (loadingCart) {
    return (
      <div className="min-h-screen bg-canvas font-sans text-ink antialiased flex flex-col">
        <Navbar />
        <main className="flex-1 flex flex-col items-center justify-center py-24 gap-3">
          <Loader2 className="w-8 h-8 text-brand-700 animate-spin" aria-hidden="true" />
          <p className="text-ink-muted text-sm font-medium">Đang tải thông tin đơn hàng...</p>
        </main>
        <Footer />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-canvas font-sans text-ink antialiased flex flex-col">
        <Navbar />
        <main className="flex-1 flex flex-col items-center justify-center py-20 px-4 text-center">
          <div className="max-w-md w-full bg-surface-card border border-line rounded-2xl p-8 space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-brand-50 text-brand-700 flex items-center justify-center mx-auto">
              <ShoppingBag className="w-8 h-8" aria-hidden="true" />
            </div>
            <h1 className="font-display text-xl font-bold text-ink">
              Chưa có sản phẩm để thanh toán
            </h1>
            <p className="text-sm text-ink-muted">
              Giỏ hàng của bạn đang trống hoặc bạn chưa chọn sản phẩm nào để đặt hàng.
            </p>
            <button
              type="button"
              onClick={() => navigate('/cart')}
              className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-xl text-sm font-bold bg-brand-700 hover:bg-brand-800 text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Quay lại giỏ hàng</span>
            </button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const isFormIncomplete =
    !formData.fullName.trim() ||
    !formData.phone.trim() ||
    (shippingMethod !== 'pickup' && !formData.address.trim());

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased flex flex-col">
      <Navbar />

      <MultiVoucherDrawer
        isOpen={voucherDrawerOpen}
        onClose={() => setVoucherDrawerOpen(false)}
        availableVouchers={availableVouchers}
        orderSubtotal={subtotal}
        shippingFee={shippingFee ?? 0}
        initialGiamGiaDon={appliedGiamGiaDon}
        initialFreeShip={appliedFreeShip}
        onApplySuccess={handleApplyMultiResult}
      />

      <main className="w-full flex-1">
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-16 space-y-5">
          {/* ── Breadcrumb & Security Badge ── */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-muted">
              <Link
                to="/"
                className="hover:text-brand-700 transition-colors inline-flex items-center gap-1 font-medium"
              >
                <Home className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Trang chủ</span>
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
              <Link to="/cart" className="hover:text-brand-700 transition-colors font-medium">
                Giỏ hàng
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
              <span className="text-ink font-semibold">Thanh toán</span>
            </nav>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-status-success-bg border border-status-success-border text-status-success-text text-xs font-semibold">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Thanh toán an toàn SmartZone</span>
            </div>
          </div>

          {/* ── Stepper Navigation (3 bước) ── */}
          <div className="bg-surface-card border border-line rounded-2xl p-4 sm:p-5">
            <div className="max-w-3xl mx-auto grid grid-cols-3 items-center relative">
              <div className="absolute left-[16%] right-[16%] top-4 h-0.5 bg-line z-0" />
              <div className="absolute left-[16%] w-[34%] top-4 h-0.5 bg-brand-700 z-0" />

              <Link
                to="/cart"
                className="relative z-10 flex flex-col items-center gap-1.5 hover:opacity-85 transition-opacity"
              >
                <div className="w-8 h-8 rounded-full bg-status-success text-white flex items-center justify-center ring-4 ring-status-success-bg">
                  <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
                </div>
                <span className="font-display text-xs sm:text-sm font-semibold text-status-success-text">
                  1. Giỏ hàng
                </span>
              </Link>

              <div className="relative z-10 flex flex-col items-center gap-1.5">
                <div className="w-8 h-8 rounded-full bg-brand-700 text-white flex items-center justify-center font-bold text-xs ring-4 ring-brand-50">
                  2
                </div>
                <span className="font-display text-xs sm:text-sm font-bold text-brand-700">
                  2. Thanh toán
                </span>
              </div>

              <div className="relative z-10 flex flex-col items-center gap-1.5">
                <div className="w-8 h-8 rounded-full bg-surface-card border border-line-strong text-ink-subtle flex items-center justify-center font-bold text-xs">
                  3
                </div>
                <span className="font-display text-xs sm:text-sm font-medium text-ink-subtle">
                  3. Hoàn tất
                </span>
              </div>
            </div>
          </div>

          {/* ── Main Two-Column Form ── */}
          <form
            onSubmit={handleCreateOrder}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
          >
            {/* CỘT TRÁI (7 cols): Thông tin nhận hàng, Vận chuyển, Thanh toán */}
            <div className="lg:col-span-7 space-y-5">
              {/* KHỐI 1: Thông tin người nhận hàng */}
              <section className="bg-surface-card border border-line rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5 pb-3 border-b border-line-subtle">
                  <span className="w-8 h-8 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <h2 className="font-display text-base font-bold text-ink">
                    1. Thông tin người nhận hàng
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="fullName" className="text-xs font-semibold text-ink">
                      Họ và tên khách hàng <span className="text-status-danger">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <User
                        className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="fullName"
                        type="text"
                        value={formData.fullName}
                        onChange={(e) => handleInputChange('fullName', e.target.value)}
                        placeholder="Ví dụ: Nguyễn Tuấn Anh"
                        className="w-full h-10 pl-10 pr-3.5 bg-canvas border border-line-strong rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition-colors"
                      />
                    </div>
                    {formErrors.fullName && (
                      <p className="text-status-danger-text text-xs font-medium">
                        {formErrors.fullName}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="phone" className="text-xs font-semibold text-ink">
                      Số điện thoại liên hệ <span className="text-status-danger">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <Phone
                        className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => handleInputChange('phone', e.target.value)}
                        placeholder="Ví dụ: 0988 123 456"
                        className="w-full h-10 pl-10 pr-3.5 bg-canvas border border-line-strong rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition-colors tabular-nums"
                      />
                    </div>
                    {formErrors.phone && (
                      <p className="text-status-danger-text text-xs font-medium">
                        {formErrors.phone}
                      </p>
                    )}
                  </div>
                </div>

                {/* Địa chỉ giao hàng */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label htmlFor="address" className="text-xs font-semibold text-ink">
                      {shippingMethod === 'pickup' ? (
                        'Địa chỉ nhận hàng (Tại cửa hàng)'
                      ) : (
                        <>
                          Số nhà, tên đường / Địa chỉ giao hàng{' '}
                          <span className="text-status-danger">*</span>
                        </>
                      )}
                    </label>

                    {shippingMethod !== 'pickup' && (
                      <div className="relative inline-flex items-center">
                        <select
                          id="addressBookSelect"
                          aria-label="Chọn từ sổ địa chỉ"
                          value={selectedAddressId}
                          onChange={handleAddressSelect}
                          disabled={loadingAddresses || addresses.length === 0}
                          className="text-xs h-8 pl-2.5 pr-7 bg-canvas hover:bg-surface-subtle border border-line-strong rounded-lg text-ink font-medium focus:bg-surface-card focus:outline-none focus:border-brand-600 appearance-none cursor-pointer transition-colors max-w-[200px] truncate disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <option value="">
                            {loadingAddresses
                              ? 'Đang tải...'
                              : addresses.length === 0
                              ? 'Sổ địa chỉ trống'
                              : 'Chọn từ sổ địa chỉ'}
                          </option>
                          {addresses.map((addr) => {
                            const displayName = addr.TenGoiNho || addr.DiaChiNha || 'Địa chỉ';
                            const defTag = addr.LaMacDinh ? ' (Mặc định)' : '';
                            const fullAddr = [
                              addr.DiaChiNha,
                              addr.PhuongXa,
                              addr.QuanHuyen,
                              addr.TinhThanh,
                            ]
                              .filter(Boolean)
                              .join(', ');
                            return (
                              <option key={addr.MaDiaChi} value={addr.MaDiaChi} title={fullAddr}>
                                {displayName}
                                {defTag}
                              </option>
                            );
                          })}
                        </select>
                        <ChevronDown
                          className="w-3.5 h-3.5 text-ink-subtle absolute right-2 pointer-events-none"
                          aria-hidden="true"
                        />
                      </div>
                    )}
                  </div>

                  {shippingMethod === 'pickup' ? (
                    <div className="p-3.5 rounded-xl bg-status-success-bg border border-status-success-border flex items-center gap-2.5 text-xs sm:text-sm text-status-success-text">
                      <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="font-semibold">{STORE_PICKUP_ADDRESS}</span>
                    </div>
                  ) : (
                    <>
                      <div className="relative flex items-center">
                        <MapPin
                          className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          id="address"
                          type="text"
                          value={formData.address}
                          onChange={(e) => handleInputChange('address', e.target.value)}
                          placeholder="Ví dụ: 123 Đường Lê Lợi, Phường Bến Nghé, Quận 1, TP. HCM"
                          className="w-full h-10 pl-10 pr-3.5 bg-canvas border border-line-strong rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition-colors"
                        />
                      </div>
                      {formErrors.address && (
                        <p className="text-status-danger-text text-xs font-medium">
                          {formErrors.address}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {/* Ghi chú */}
                <div className="space-y-1.5">
                  <label htmlFor="note" className="text-xs font-semibold text-ink">
                    Ghi chú giao hàng
                  </label>
                  <textarea
                    id="note"
                    rows={2}
                    value={formData.note}
                    onChange={(e) => handleInputChange('note', e.target.value)}
                    placeholder="Giao trong giờ hành chính, gọi trước 15 phút..."
                    className="w-full p-3 bg-canvas border border-line-strong rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition-colors resize-none"
                  />
                </div>
              </section>

              {/* KHỐI 2: Phương thức vận chuyển */}
              <section className="bg-surface-card border border-line rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5 pb-3 border-b border-line-subtle">
                  <span className="w-8 h-8 rounded-xl bg-status-success-bg text-status-success-strong flex items-center justify-center shrink-0">
                    <Truck className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-base font-bold text-ink">
                      2. Phương thức vận chuyển
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Phí vận chuyển được tính theo khu vực &amp; hình thức giao nhận
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {/* Giao tiêu chuẩn */}
                  <label
                    className={`p-4 rounded-xl border-2 flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                      shippingMethod === 'standard'
                        ? 'bg-brand-50/50 border-brand-700'
                        : 'bg-canvas border-line hover:border-brand-300'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        id="shipping-standard"
                        type="radio"
                        name="shipping_method"
                        checked={shippingMethod === 'standard'}
                        onChange={() => setShippingMethod('standard')}
                        className="mt-1 accent-brand-700 cursor-pointer shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-ink">Giao hàng tiêu chuẩn</span>
                          {shippingZone && (
                            <span className="text-[11px] font-semibold bg-brand-50 text-brand-700 border border-brand-200 px-2 py-0.5 rounded-full">
                              {shippingZone === 'hcm_inner'
                                ? 'Nội thành TP.HCM'
                                : shippingZone === 'hcm_outer'
                                ? 'Ngoại thành TP.HCM'
                                : 'Tỉnh/TP khác'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                          {shippingZone === null
                            ? 'Nội thành TP.HCM: 15.000đ · Ngoại thành TP.HCM: 25.000đ · Tỉnh/TP khác: 35.000đ'
                            : shippingZone === 'hcm_inner'
                            ? 'Giao tiêu chuẩn 1 – 2 ngày làm việc (Nội thành TP.HCM)'
                            : shippingZone === 'hcm_outer'
                            ? 'Giao tiêu chuẩn 1 – 3 ngày làm việc (Ngoại thành TP.HCM)'
                            : 'Giao tiêu chuẩn 2 – 4 ngày làm việc (Tỉnh/Thành phố khác)'}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-display text-sm sm:text-base font-bold text-ink tabular-nums">
                        {standardFeePreview === null ? '-- đ' : formatVND(standardFeePreview)}
                      </span>
                    </div>
                  </label>

                  {/* Giao hỏa tốc 2H */}
                  <label
                    className={`p-4 rounded-xl border-2 flex items-center justify-between gap-4 transition-colors ${
                      !isExpressAvailable
                        ? 'bg-canvas/60 border-line opacity-55 cursor-not-allowed'
                        : shippingMethod === 'express'
                        ? 'bg-brand-50/50 border-brand-700 cursor-pointer'
                        : 'bg-canvas border-line hover:border-brand-300 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        id="shipping-express"
                        type="radio"
                        name="shipping_method"
                        checked={shippingMethod === 'express'}
                        disabled={!isExpressAvailable}
                        onChange={() => {
                          if (isExpressAvailable) setShippingMethod('express');
                        }}
                        className="mt-1 accent-brand-700 cursor-pointer disabled:cursor-not-allowed shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-ink">Giao hỏa tốc 2H</span>
                          <span className="text-[11px] font-semibold bg-accent-50 text-accent-700 border border-accent-200 px-2 py-0.5 rounded-full">
                            Nội thành TP.HCM
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                          {isExpressAvailable
                            ? 'Nhận hàng nhanh trong vòng 2 giờ tại khu vực Nội thành TP.HCM'
                            : 'Chỉ áp dụng cho địa chỉ giao hàng thuộc Nội thành TP.HCM'}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-display text-sm sm:text-base font-bold text-ink tabular-nums">
                        {formatVND(SHIPPING_FEE_TABLE.EXPRESS_HCM_INNER)}
                      </span>
                    </div>
                  </label>

                  {/* Nhận tại cửa hàng */}
                  <label
                    className={`p-4 rounded-xl border-2 flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                      shippingMethod === 'pickup'
                        ? 'bg-status-success-bg/50 border-status-success-strong'
                        : 'bg-canvas border-line hover:border-brand-300'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        id="shipping-pickup"
                        type="radio"
                        name="shipping_method"
                        checked={shippingMethod === 'pickup'}
                        onChange={() => setShippingMethod('pickup')}
                        className="mt-1 accent-status-success-strong cursor-pointer shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-ink">Nhận tại cửa hàng</span>
                          <span className="text-[11px] font-semibold bg-status-success-bg text-status-success-text border border-status-success-border px-2 py-0.5 rounded-full">
                            Miễn phí
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                          Nhận trực tiếp tại Showroom SmartZone (123 Lê Lợi, Q.1, TP.HCM)
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-display text-sm sm:text-base font-bold text-status-success-text tabular-nums">
                        0 ₫
                      </span>
                    </div>
                  </label>
                </div>
              </section>

              {/* KHỐI 3: Phương thức thanh toán */}
              <section className="bg-surface-card border border-line rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5 pb-3 border-b border-line-subtle">
                  <span className="w-8 h-8 rounded-xl bg-accent-50 text-accent-700 flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <h2 className="font-display text-base font-bold text-ink">
                    3. Phương thức thanh toán
                  </h2>
                </div>

                <div className="space-y-2.5">
                  {/* COD */}
                  <label
                    className={`flex items-start gap-3 p-4 rounded-xl border-2 transition-colors cursor-pointer ${
                      paymentMethod === 'COD'
                        ? 'bg-brand-50/50 border-brand-700'
                        : 'bg-canvas border-line hover:border-brand-300'
                    }`}
                  >
                    <input
                      id="payment-cod"
                      type="radio"
                      checked={paymentMethod === 'COD'}
                      onChange={() => setPaymentMethod('COD')}
                      className="mt-1 accent-brand-700 cursor-pointer shrink-0"
                      name="payment_method"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Banknote
                            className="w-5 h-5 text-status-success-strong shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-bold text-ink">
                            COD (Thanh toán khi nhận hàng)
                          </span>
                          <span className="text-[11px] font-semibold bg-brand-700 text-white px-2 py-0.5 rounded-full">
                            Mặc định
                          </span>
                        </div>
                        <span className="text-xs font-medium text-ink-subtle">Tiền mặt</span>
                      </div>
                      <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                        Kiểm tra tem niêm phong và ngoại quan thiết bị trước khi thanh toán cho nhân
                        viên giao hàng.
                      </p>
                    </div>
                  </label>

                  {/* VNPay */}
                  <label
                    className={`flex items-start gap-3 p-4 rounded-xl border-2 transition-colors cursor-pointer ${
                      paymentMethod === 'VNPAY'
                        ? 'bg-brand-50/50 border-brand-700'
                        : 'bg-canvas border-line hover:border-brand-300'
                    }`}
                  >
                    <input
                      id="payment-vnpay"
                      type="radio"
                      checked={paymentMethod === 'VNPAY'}
                      onChange={() => setPaymentMethod('VNPAY')}
                      className="mt-1 accent-brand-700 cursor-pointer shrink-0"
                      name="payment_method"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <CreditCard
                            className="w-5 h-5 text-brand-700 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-bold text-ink">
                            VNPay (Thẻ ATM nội địa / Ngân hàng)
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-brand-700">Cổng VNPay</span>
                      </div>
                      <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                        Thanh toán trực tuyến qua cổng VNPay bằng thẻ ATM nội địa hoặc tài khoản
                        ngân hàng liên kết.
                      </p>
                    </div>
                  </label>

                  {/* ZaloPay */}
                  <label
                    className={`flex items-start gap-3 p-4 rounded-xl border-2 transition-colors cursor-pointer ${
                      paymentMethod === 'ZALOPAY'
                        ? 'bg-brand-50/50 border-brand-700'
                        : 'bg-canvas border-line hover:border-brand-300'
                    }`}
                  >
                    <input
                      id="payment-zalopay"
                      type="radio"
                      checked={paymentMethod === 'ZALOPAY'}
                      onChange={() => setPaymentMethod('ZALOPAY')}
                      className="mt-1 accent-brand-700 cursor-pointer shrink-0"
                      name="payment_method"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <ZaloPayLogo className="h-5 w-auto shrink-0" />
                          <span className="text-sm font-bold text-ink">
                            ZaloPay (Ví điện tử / Thẻ ATM)
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-brand-600">Cổng ZaloPay</span>
                      </div>
                      <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                        Thanh toán trực tuyến qua cổng ZaloPay bằng ví ZaloPay hoặc thẻ ATM nội địa.
                      </p>
                    </div>
                  </label>
                </div>
              </section>
            </div>

            {/* CỘT PHẢI (5 cols): Kiện hàng, Đa Voucher & Tóm tắt đơn hàng */}
            <aside className="lg:col-span-5 sticky top-24">
              <div className="bg-surface-card border border-line rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-line-subtle">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                    <h3 className="font-display text-base font-bold text-ink">
                      Kiện hàng ({items.length} sản phẩm)
                    </h3>
                  </div>
                  <Link
                    className="text-xs text-brand-700 hover:underline font-semibold"
                    to="/cart"
                  >
                    Chỉnh sửa
                  </Link>
                </div>

                {/* Danh sách sản phẩm */}
                <div className="divide-y divide-line-subtle max-h-72 overflow-y-auto pr-1">
                  {items.map((it, idx) => {
                    const itemImg =
                      it.AnhHienThi ||
                      it.AnhBienThe ||
                      it.AnhSnapshot ||
                      it.Anh ||
                      it.HinhAnh ||
                      it.image;
                    const itemPrice = Number(it.Gia || it.DonGia || 0);
                    const itemQty = Number(it.SoLuong || 1);
                    const itemTotal = itemPrice * itemQty;

                    return (
                      <div
                        key={it.id || it.MaSanPham || idx}
                        className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="w-16 h-16 rounded-xl bg-white border border-line-subtle p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                          {itemImg ? (
                            <img
                              className="w-full h-full object-contain"
                              alt={it.TenSanPham}
                              src={itemImg}
                            />
                          ) : (
                            <Smartphone className="w-6 h-6 text-line-strong" aria-hidden="true" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p
                            className="font-display text-sm font-bold text-ink truncate"
                            title={it.TenSanPham}
                          >
                            {it.TenSanPham}
                          </p>
                          <p className="text-xs text-ink-muted mt-0.5">
                            Màu: <strong className="text-ink-secondary">{it.MauSac || 'Mặc định'}</strong>
                            <span className="mx-1">·</span>
                            {it.DungLuong || 'Tiêu chuẩn'}
                          </p>
                          <div className="flex items-center justify-between mt-1.5">
                            <span className="text-xs font-medium text-ink-subtle tabular-nums">
                              SL: ×{itemQty}
                            </span>
                            <span className="font-display text-sm font-extrabold text-accent-600 tabular-nums">
                              {formatVND(itemTotal)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Chọn Đa Voucher */}
                <div className="pt-3 border-t border-line-subtle space-y-2">
                  <button
                    id="checkout-open-voucher-drawer-btn"
                    type="button"
                    onClick={() => setVoucherDrawerOpen(true)}
                    className="w-full p-3 rounded-xl border border-dashed border-brand-400 hover:border-brand-700 bg-brand-50/50 hover:bg-brand-50 transition-colors flex items-center justify-between gap-2 cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-brand-700 text-white flex items-center justify-center shrink-0">
                        <Ticket className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="text-left min-w-0">
                        <span className="block text-xs sm:text-sm font-bold text-brand-700 group-hover:underline">
                          Chọn hoặc tìm mã giảm giá
                        </span>
                        <span className="block text-[11px] text-ink-muted truncate">
                          {appliedCount > 0
                            ? `Đang áp dụng ${appliedCount}/2 mã ưu đãi`
                            : 'Chọn tối đa 1 mã Giảm đơn + 1 mã Freeship'}
                        </span>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-0.5 text-xs font-bold text-brand-700 shrink-0">
                      <span>{appliedCount > 0 ? 'Đổi mã' : 'Chọn'}</span>
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </button>

                  {appliedCount > 0 && (
                    <div className="space-y-1.5">
                      {appliedGiamGiaDon && (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-brand-50 border border-brand-200">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Tag className="w-3.5 h-3.5 text-brand-700 shrink-0" aria-hidden="true" />
                            <span className="text-xs font-bold text-brand-700 font-mono truncate">
                              {orderCodeKey}
                            </span>
                            <span className="text-[11px] font-semibold text-brand-700 tabular-nums">
                              (-{formatVND(soTienGiamDon)})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveSingleVoucher('GiamGiaDon')}
                            className="text-ink-subtle hover:text-status-danger-text p-0.5 rounded transition-colors cursor-pointer"
                            title="Gỡ mã giảm giá đơn hàng"
                            aria-label="Gỡ mã giảm giá đơn hàng"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}

                      {appliedFreeShip && (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-status-success-bg border border-status-success-border">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Truck
                              className="w-3.5 h-3.5 text-status-success-strong shrink-0"
                              aria-hidden="true"
                            />
                            <span className="text-xs font-bold text-status-success-text font-mono truncate">
                              {shipCodeKey}
                            </span>
                            <span className="text-[11px] font-semibold text-status-success-text truncate tabular-nums">
                              {shippingMethod === 'pickup'
                                ? '(Nhận tại cửa hàng - 0đ)'
                                : shippingFee === null
                                ? '(Nhập địa chỉ để tính)'
                                : `(-${formatVND(soTienGiamShip)})`}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveSingleVoucher('FreeShip')}
                            className="text-ink-subtle hover:text-status-danger-text p-0.5 rounded transition-colors cursor-pointer"
                            title="Gỡ mã miễn phí vận chuyển"
                            aria-label="Gỡ mã miễn phí vận chuyển"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Bảng tính tiền */}
                <div className="space-y-2 pt-3 border-t border-line-subtle text-sm">
                  <div className="flex justify-between text-ink-muted">
                    <span>Tạm tính ({items.length} món)</span>
                    <span className="font-semibold text-ink tabular-nums">
                      {formatVND(subtotal)}
                    </span>
                  </div>

                  <div className="flex justify-between text-ink-muted">
                    <span>Phí giao hàng</span>
                    <span
                      className={`font-semibold tabular-nums ${
                        shippingFee === null
                          ? 'text-ink-subtle'
                          : shippingFee === 0
                          ? 'text-status-success-text'
                          : 'text-ink'
                      }`}
                    >
                      {shippingFee === null
                        ? '-- đ'
                        : shippingFee === 0
                        ? 'Miễn phí'
                        : formatVND(shippingFee)}
                    </span>
                  </div>

                  {(appliedGiamGiaDon || soTienGiamDon > 0) && (
                    <div className="flex justify-between text-accent-700 font-semibold text-xs sm:text-sm">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Tag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          Giảm sản phẩm{orderCodeKey ? ` (${orderCodeKey})` : ''}
                        </span>
                      </span>
                      <span className="shrink-0 ml-2 tabular-nums">
                        -{formatVND(soTienGiamDon)}
                      </span>
                    </div>
                  )}

                  {(appliedFreeShip || soTienGiamShip > 0) && (
                    <div className="flex justify-between text-status-success-text font-semibold text-xs sm:text-sm">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          Giảm phí vận chuyển{shipCodeKey ? ` (${shipCodeKey})` : ''}
                        </span>
                      </span>
                      <span className="shrink-0 ml-2 tabular-nums">
                        -{formatVND(soTienGiamShip)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Tổng thanh toán */}
                <div className="p-4 bg-canvas border border-line rounded-xl flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-ink block">Tổng thanh toán</span>
                    <span className="text-[11px] text-ink-subtle">Đã bao gồm VAT</span>
                  </div>
                  <div className="text-right">
                    <span className="font-display text-2xl font-extrabold text-accent-600 block tabular-nums tracking-tight">
                      {formatVND(totalAmount)}
                    </span>
                    {totalDiscount > 0 && (
                      <span className="text-[11px] text-status-success-text font-semibold tabular-nums">
                        Tiết kiệm {formatVND(totalDiscount)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Checkbox điều khoản */}
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    defaultChecked
                    className="mt-0.5 accent-brand-700 w-4 h-4 rounded cursor-pointer shrink-0"
                  />
                  <span className="text-xs text-ink-muted leading-relaxed">
                    Tôi đồng ý với{' '}
                    <span className="text-brand-700 font-semibold">Điều khoản dịch vụ</span> &amp;{' '}
                    <span className="text-brand-700 font-semibold">Chính sách bảo mật</span> của
                    SmartZone.
                  </span>
                </label>

                {/* Submit CTA */}
                <button
                  id="submit-order-btn"
                  type="submit"
                  disabled={isSubmitting || isFormIncomplete}
                  className={`w-full h-12 px-5 rounded-xl font-display text-sm sm:text-base font-bold transition-colors flex items-center justify-center gap-2 tabular-nums ${
                    isSubmitting || isFormIncomplete
                      ? 'bg-surface-subtle text-ink-subtle cursor-not-allowed'
                      : 'bg-accent-600 hover:bg-accent-700 text-white cursor-pointer'
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                      <span>Đang xử lý đơn hàng...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                      <span>Đặt hàng ({formatVND(totalAmount)})</span>
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center gap-1.5 text-xs text-ink-subtle pt-1">
                  <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Cần hỗ trợ? Gọi <strong className="text-brand-700 tabular-nums">1900 6868</strong>
                  </span>
                </div>
              </div>
            </aside>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default CheckoutPage;
