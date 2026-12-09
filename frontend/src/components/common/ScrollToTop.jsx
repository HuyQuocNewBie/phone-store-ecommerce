import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ChevronUp } from 'lucide-react';

/**
 * ScrollToTop — Floating Action Button (FAB) ở góc dưới bên phải,
 * căn thẳng hàng tuyệt đối với nút Trợ lý AI trên cả Mobile và Desktop.
 * Hiển thị khi window.scrollY > 300px. Khi click sẽ cuộn mượt lên đầu trang.
 */
const ScrollToTop = () => {
  const location = useLocation();
  const [isVisible, setIsVisible] = useState(false);

  const isProductDetailRoute = /^\/products\/[^/]+$/.test(location.pathname);

  useEffect(() => {
    const toggleVisibility = () => {
      if (window.scrollY > 300) {
        setIsVisible(true);
      } else {
        setIsVisible(false);
      }
    };

    window.addEventListener('scroll', toggleVisibility, { passive: true });
    toggleVisibility(); // Kiểm tra ngay khi mount

    return () => window.removeEventListener('scroll', toggleVisibility);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  return (
    <button
      type="button"
      id="btn-scroll-to-top"
      aria-label="Cuộn lên đầu trang"
      onClick={scrollToTop}
      className={`fixed right-3.5 sm:right-6 z-[90] w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-2xl flex items-center justify-center
        bg-ink/90 hover:bg-brand-700 text-white border border-white/10
        shadow-popover hover:shadow-modal transition-all duration-300 ease-smooth transform active:scale-95 cursor-pointer
        focus:outline-none focus:ring-2 focus:ring-brand-500/50
        ${isProductDetailRoute ? 'bottom-[144px] md:bottom-[88px]' : 'bottom-[80px] sm:bottom-[88px]'}
        ${
          isVisible
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
    >
      <ChevronUp className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
    </button>
  );
};

export default ScrollToTop;
