import { Link } from 'react-router-dom';
import { Home, Smartphone, Ticket, ArrowLeft } from 'lucide-react';
import Navbar from '../components/user/Navbar';
import Footer from '../components/user/Footer';

/**
 * NotFoundPage — Trang báo lỗi 404 SmartZone
 * Đồng bộ nhận diện thương hiệu SmartZone với tạo hình 404 sắc nét,
 * thông điệp rõ ràng và cụm nút điều hướng nhanh.
 */
const NotFoundPage = () => {
  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased flex flex-col">
      <Navbar />

      <main className="flex-1 w-full flex items-center justify-center">
        <section className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20 text-center">
          {/* Tạo hình số 404 sắc nét đồng bộ nhận diện SmartZone */}
          <div
            aria-label="Lỗi 404"
            className="flex items-center justify-center gap-2 sm:gap-4 select-none mb-6"
          >
            <span className="font-display font-extrabold tracking-tight text-brand-900 leading-none text-[88px] sm:text-[136px] md:text-[160px] tabular-nums">
              4
            </span>

            {/* Chữ số 0 cách điệu bằng hình học thiết bị di động & vòng sóng SmartZone */}
            <div className="relative w-24 h-24 sm:w-36 sm:h-36 md:w-40 md:h-40 rounded-full bg-surface-card border-2 border-brand-200 flex items-center justify-center shrink-0">
              <svg
                aria-hidden="true"
                viewBox="0 0 160 160"
                fill="none"
                className="w-full h-full p-2"
              >
                {/* Vòng đồng tâm hình học chính xác */}
                <circle
                  cx="80"
                  cy="80"
                  r="68"
                  stroke="#BFDBFE"
                  strokeWidth="1.5"
                  strokeDasharray="6 6"
                />
                <circle cx="80" cy="80" r="50" stroke="#DBEAFE" strokeWidth="1.5" />

                {/* Khung điện thoại tối giản chính giữa */}
                <rect
                  x="56"
                  y="36"
                  width="48"
                  height="88"
                  rx="10"
                  fill="#0F172A"
                  stroke="#1D4ED8"
                  strokeWidth="2.5"
                />
                {/* Tai thỏ / loa thoại */}
                <rect x="70" y="43" width="20" height="3.5" rx="1.75" fill="#475569" />

                {/* Biểu tượng mất kết nối hình học trên màn hình */}
                <path
                  d="M70 72L90 92M90 72L70 92"
                  stroke="#EA580C"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                {/* Thanh chỉ báo sóng */}
                <rect x="68" y="106" width="24" height="3.5" rx="1.75" fill="#334155" />

                {/* Chấm cam Signal Orange điểm nhấn góc trên phải */}
                <circle cx="116" cy="44" r="7" fill="#EA580C" />
                <circle cx="116" cy="44" r="3" fill="#FFFFFF" />
              </svg>
            </div>

            <span className="font-display font-extrabold tracking-tight text-brand-900 leading-none text-[88px] sm:text-[136px] md:text-[160px] tabular-nums">
              4
            </span>
          </div>

          {/* Tiêu đề & mô tả lỗi thân thiện */}
          <div className="max-w-xl mx-auto space-y-3">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink tracking-tight leading-snug">
              Không tìm thấy trang bạn yêu cầu
            </h1>
            <p className="text-sm sm:text-base text-ink-muted leading-relaxed">
              Đường dẫn này có thể đã thay đổi, sản phẩm đã ngừng kinh doanh hoặc địa chỉ URL bị nhập chưa chính xác. Bạn có thể quay lại trang chủ hoặc tiếp tục khám phá thiết bị tại SmartZone.
            </p>
          </div>

          {/* Cụm nút điều hướng nhanh */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-brand-700 hover:bg-brand-800 active:bg-brand-900 text-white font-display text-sm font-bold transition-colors"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Về trang chủ</span>
            </Link>

            <Link
              to="/products"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-surface-card hover:bg-surface-subtle text-ink border border-line-strong font-display text-sm font-bold transition-colors"
            >
              <Smartphone className="w-4 h-4 text-brand-700" aria-hidden="true" />
              <span>Khám phá điện thoại</span>
            </Link>
          </div>

          {/* Liên kết phụ gọn gàng */}
          <div className="mt-8 pt-6 border-t border-line flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm text-ink-muted">
            <Link
              to="/vouchers"
              className="inline-flex items-center gap-1.5 font-semibold text-ink-secondary hover:text-brand-700 transition-colors"
            >
              <Ticket className="w-4 h-4 text-accent-600" aria-hidden="true" />
              <span>Xem kho ưu đãi / Voucher</span>
            </Link>
            <button
              type="button"
              onClick={() => window.history.back()}
              className="inline-flex items-center gap-1.5 font-semibold text-ink-secondary hover:text-brand-700 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Quay lại trang trước</span>
            </button>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
};

export default NotFoundPage;
