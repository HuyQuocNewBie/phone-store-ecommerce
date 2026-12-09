import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Reusable Pagination component
 * 
 * @param {number} currentPage - Current active page (1-indexed)
 * @param {number} totalPages - Total number of pages
 * @param {number} totalItems - Total number of records/items
 * @param {number} itemsPerPage - Number of items displayed per page
 * @param {function} onPageChange - Callback when page changes: (page: number) => void
 * @param {string} [className] - Optional container CSS class name
 */
const Pagination = ({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  itemsPerPage = 10,
  onPageChange,
  className = '',
}) => {
  // Tự động ẩn thanh phân trang nếu totalPages <= 1
  if (!totalPages || totalPages <= 1) {
    return null;
  }

  // Tính toán chỉ số bắt đầu và kết thúc
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min(currentPage * itemsPerPage, totalItems);

  // Tạo mảng số trang hiển thị linh hoạt (có dấu chấm lửng '...')
  const getPageNumbers = () => {
    const pages = [];
    const maxVisiblePages = 5;

    if (totalPages <= maxVisiblePages + 2) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
      return pages;
    }

    // Luôn có trang 1
    pages.push(1);

    let startPage = Math.max(2, currentPage - 1);
    let endPage = Math.min(totalPages - 1, currentPage + 1);

    if (currentPage <= 3) {
      startPage = 2;
      endPage = 4;
    } else if (currentPage >= totalPages - 2) {
      startPage = totalPages - 3;
      endPage = totalPages - 1;
    }

    if (startPage > 2) {
      pages.push('dots-prev');
    }

    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }

    if (endPage < totalPages - 1) {
      pages.push('dots-next');
    }

    // Luôn có trang cuối
    pages.push(totalPages);

    return pages;
  };

  const handlePageClick = (page) => {
    if (page >= 1 && page <= totalPages && page !== currentPage) {
      onPageChange?.(page);
    }
  };

  const pageNumbers = getPageNumbers();

  return (
    <div
      className={`flex flex-col sm:flex-row items-center justify-between gap-3 py-3.5 px-4 bg-surface-card border-t border-line select-none ${className}`}
    >
      {/* Thông tin số lượng hiển thị */}
      <div className="text-xs sm:text-sm text-ink-muted tabular-nums">
        Hiển thị <span className="font-semibold text-ink">{startItem}</span> –{' '}
        <span className="font-semibold text-ink">{endItem}</span> trên tổng số{' '}
        <span className="font-semibold text-brand-700">{totalItems}</span> mục
      </div>

      {/* Các nút điều hướng trang */}
      <div className="flex items-center gap-1.5">
        {/* Nút Trước (Previous) */}
        <button
          type="button"
          onClick={() => handlePageClick(currentPage - 1)}
          disabled={currentPage === 1}
          aria-label="Trang trước"
          className={`inline-flex items-center justify-center gap-1 min-h-[40px] px-3 rounded-xl text-sm font-semibold transition-colors ${
            currentPage === 1
              ? 'text-ink-subtle/60 bg-canvas border border-line cursor-not-allowed'
              : 'text-ink-secondary bg-surface-card border border-line-strong hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 cursor-pointer'
          }`}
          title="Trang trước"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Trước</span>
        </button>

        {/* Danh sách các số trang */}
        <div className="flex items-center gap-1">
          {pageNumbers.map((page, index) => {
            if (page === 'dots-prev' || page === 'dots-next') {
              return (
                <span
                  key={`${page}-${index}`}
                  className="w-9 h-10 flex items-center justify-center text-sm font-medium text-ink-subtle select-none"
                >
                  ...
                </span>
              );
            }

            const isActive = page === currentPage;
            return (
              <button
                key={page}
                type="button"
                onClick={() => handlePageClick(page)}
                className={`min-w-[40px] h-10 px-3 rounded-xl text-sm font-semibold tabular-nums transition-colors flex items-center justify-center cursor-pointer ${
                  isActive
                    ? 'bg-brand-700 text-white'
                    : 'text-ink-secondary bg-surface-card border border-line hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                {page}
              </button>
            );
          })}
        </div>

        {/* Nút Sau (Next) */}
        <button
          type="button"
          onClick={() => handlePageClick(currentPage + 1)}
          disabled={currentPage === totalPages}
          aria-label="Trang sau"
          className={`inline-flex items-center justify-center gap-1 min-h-[40px] px-3 rounded-xl text-sm font-semibold transition-colors ${
            currentPage === totalPages
              ? 'text-ink-subtle/60 bg-canvas border border-line cursor-not-allowed'
              : 'text-ink-secondary bg-surface-card border border-line-strong hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 cursor-pointer'
          }`}
          title="Trang sau"
        >
          <span className="hidden sm:inline">Sau</span>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

export default Pagination;
