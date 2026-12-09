import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Phone,
  Mail,
  FileText,
  CheckCircle2,
  Banknote,
  CreditCard,
  Wallet,
  ShieldCheck,
  Smartphone,
  ArrowRight,
} from 'lucide-react';

const Footer = () => {
  const [logoError, setLogoError] = useState(false);

  return (
    <footer className="w-full bg-surface-card border-t border-line mt-16 md:mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10 pb-10">
          {/* Cột 1: Thông tin thương hiệu */}
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-surface-subtle border border-line flex items-center justify-center overflow-hidden p-1 shrink-0">
                {!logoError ? (
                  <img
                    src="/assets/logo.png"
                    alt="SmartZone"
                    onError={() => setLogoError(true)}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <Smartphone className="w-5 h-5 text-brand-700" aria-hidden="true" />
                )}
              </div>
              <span className="font-display text-lg font-extrabold text-ink tracking-tight">
                Smart<span className="text-brand-700">Zone</span>
              </span>
            </Link>

            <p className="text-sm text-ink-muted leading-relaxed">
              Nền tảng bán lẻ điện thoại thông minh, máy tính bảng và phụ kiện công nghệ chính hãng
              tại Việt Nam.
            </p>

            <ul className="space-y-2 text-xs text-ink-muted">
              <li className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Tầng 8, Tòa nhà Smart Tower, 128 Nguyễn Trãi, Thanh Xuân, Hà Nội</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                <span>
                  Tổng đài: <strong className="text-ink tabular-nums">1900 6868</strong> (Miễn phí)
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                <span>cskh@smartzone.vn</span>
              </li>
              <li className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                <span>GPĐKKD: 0108962341 (Dữ liệu minh họa)</span>
              </li>
            </ul>
          </div>

          {/* Cột 2: Chính sách & Hỗ trợ */}
          <div className="space-y-4">
            <h4 className="font-display text-sm font-bold text-ink">Chính sách &amp; Hỗ trợ</h4>
            <ul className="space-y-2.5 text-sm text-ink-muted">
              <li>
                <Link
                  to="/products"
                  className="hover:text-brand-700 transition-colors inline-flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                  <span>Sản phẩm chính hãng 100%</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/products"
                  className="hover:text-brand-700 transition-colors inline-flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                  <span>Giao hàng &amp; Thanh toán tận nơi</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/user/orders"
                  className="hover:text-brand-700 transition-colors inline-flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                  <span>Theo dõi, hủy đơn &amp; Hoàn tiền</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/vouchers"
                  className="hover:text-brand-700 transition-colors inline-flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                  <span>Kho mã giảm giá &amp; Ưu đãi</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Cột 3: Phương thức thanh toán */}
          <div className="space-y-4">
            <h4 className="font-display text-sm font-bold text-ink">Phương thức thanh toán</h4>
            <p className="text-sm text-ink-muted leading-relaxed">
              Hỗ trợ thanh toán linh hoạt, minh bạch qua các cổng thanh toán nội địa phổ biến:
            </p>
            <div className="space-y-2 text-xs font-semibold text-ink-secondary">
              <div className="px-3 py-2.5 bg-canvas rounded-xl border border-line flex items-center gap-2.5">
                <Banknote className="w-4 h-4 text-status-success-strong shrink-0" aria-hidden="true" />
                <span>Tiền mặt khi nhận hàng (COD)</span>
              </div>
              <div className="px-3 py-2.5 bg-canvas rounded-xl border border-line flex items-center gap-2.5">
                <CreditCard className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                <span>Cổng thanh toán VNPay</span>
              </div>
              <div className="px-3 py-2.5 bg-canvas rounded-xl border border-line flex items-center gap-2.5">
                <Wallet className="w-4 h-4 text-brand-600 shrink-0" aria-hidden="true" />
                <span>Ví điện tử ZaloPay</span>
              </div>
            </div>
          </div>

          {/* Cột 4: Đăng ký nhận thông tin */}
          <div className="space-y-4">
            <h4 className="font-display text-sm font-bold text-ink">Nhận tin khuyến mãi</h4>
            <p className="text-sm text-ink-muted leading-relaxed">
              Đăng ký email để cập nhật nhanh sản phẩm mới ra mắt và mã giảm giá từ SmartZone.
            </p>
            <form onSubmit={(e) => e.preventDefault()} className="space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  className="flex-1 min-w-0 h-10 px-3 bg-canvas border border-line-strong rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition-colors"
                  placeholder="Nhập email của bạn..."
                  aria-label="Email nhận tin khuyến mãi"
                  type="email"
                />
                <button
                  className="h-10 px-4 bg-accent-600 hover:bg-accent-700 text-white text-xs font-semibold rounded-xl transition-colors shrink-0 inline-flex items-center gap-1 cursor-pointer"
                  type="submit"
                >
                  <span>Đăng ký</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </form>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-brand-50 border border-brand-200 rounded-xl text-xs font-semibold text-brand-700">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Giao dịch bảo mật &amp; minh bạch</span>
            </div>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="pt-6 border-t border-line-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-subtle">
          <p className="text-center sm:text-left">
            © 2025 SmartZone. Nền tảng thương mại điện tử &amp; vận hành bán lẻ thiết bị di động.
          </p>
          <div className="flex items-center gap-4">
            <Link to="/products" className="hover:text-brand-700 transition-colors">
              Sản phẩm
            </Link>
            <Link to="/compare" className="hover:text-brand-700 transition-colors">
              So sánh thiết bị
            </Link>
            <Link to="/vouchers" className="hover:text-brand-700 transition-colors">
              Kho Voucher
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
