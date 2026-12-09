import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { X, Cpu } from "lucide-react";

const SpecDrawer = ({ isOpen, onClose, specGroups = [], productName, productImage }) => {
  const [activeTab, setActiveTab] = useState(0);
  const [stickyVisible, setStickyVisible] = useState(false);
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [animating, setAnimating] = useState(false);

  const scrollAreaRef = useRef(null);
  const mainProductRef = useRef(null);
  const tabsContainerRef = useRef(null);
  const groupRefs = useRef([]);
  const tabButtonRefs = useRef([]);
  const isClickScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef(null);
  const rafIdRef = useRef(null);

  useEffect(() => {
    return () => {
      document.body.style.overflow = "";
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      document.body.style.overflow = "hidden";
      setActiveTab(0);
      setStickyVisible(false);
      isClickScrollingRef.current = false;
      const timer = setTimeout(() => setAnimating(true), 15);
      return () => {
        clearTimeout(timer);
        document.body.style.overflow = "";
      };
    } else {
      setAnimating(false);
      document.body.style.overflow = "";
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
      const timer = setTimeout(() => setShouldRender(false), 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape" && isOpen) onClose();
    };
    if (isOpen) document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const handleScrollActiveTab = useCallback(() => {
    if (rafIdRef.current) return;

    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null;
      const area = scrollAreaRef.current;
      if (!area) return;

      const mainHeight = mainProductRef.current?.offsetHeight || 280;
      const scrolled = area.scrollTop >= mainHeight - 10;
      setStickyVisible(scrolled);

      if (isClickScrollingRef.current) return;

      const stickyHeight = scrolled ? 118 : 45;
      const threshold = stickyHeight + 35;
      let currentIdx = 0;
      groupRefs.current.forEach((ref, idx) => {
        if (ref) {
          const areaRect = area.getBoundingClientRect();
          const refRect = ref.getBoundingClientRect();
          if (refRect.top - areaRect.top <= threshold) {
            currentIdx = idx;
          }
        }
      });

      setActiveTab((prev) => {
        if (prev !== currentIdx) {
          if (tabsContainerRef.current && tabButtonRefs.current[currentIdx]) {
            const container = tabsContainerRef.current;
            const button = tabButtonRefs.current[currentIdx];
            const scrollLeft =
              button.offsetLeft - container.offsetWidth / 2 + button.offsetWidth / 2;
            container.scrollTo({ left: scrollLeft, behavior: "smooth" });
          }
          return currentIdx;
        }
        return prev;
      });
    });
  }, []);

  const handleTabClick = useCallback(
    (idx) => {
      setActiveTab(idx);
      isClickScrollingRef.current = true;

      if (tabsContainerRef.current && tabButtonRefs.current[idx]) {
        const container = tabsContainerRef.current;
        const button = tabButtonRefs.current[idx];
        const scrollLeft =
          button.offsetLeft - container.offsetWidth / 2 + button.offsetWidth / 2;
        container.scrollTo({ left: scrollLeft, behavior: "smooth" });
      }

      const area = scrollAreaRef.current;
      if (!area) return;

      if (idx === 0) {
        area.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const target = groupRefs.current[idx];
        if (target) {
          const areaRect = area.getBoundingClientRect();
          const targetRect = target.getBoundingClientRect();
          const targetAbsoluteTop = targetRect.top - areaRect.top + area.scrollTop;
          const headerExpandDiff = !stickyVisible ? 73 : 0;
          const stickyHeight = 118;
          const breathingRoom = 20;
          const targetScrollTop =
            targetAbsoluteTop + headerExpandDiff - stickyHeight - breathingRoom;

          area.scrollTo({
            top: Math.max(0, targetScrollTop),
            behavior: "smooth",
          });
        }
      }

      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = setTimeout(() => {
        isClickScrollingRef.current = false;
      }, 800);
    },
    [stickyVisible]
  );

  const handleTabWheel = useCallback((e) => {
    if (tabsContainerRef.current) {
      tabsContainerRef.current.scrollLeft += e.deltaY;
    }
  }, []);

  if (!shouldRender) return null;

  return createPortal(
    <>
      <div
        className={`fixed inset-0 z-[9998] bg-ink/45 transition-opacity duration-300 ease-smooth ${
          animating ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        id="specDrawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="specDrawerTitle"
        className={`fixed top-0 right-0 z-[9999] h-full w-full md:w-[600px]
                   bg-surface-card border-l border-line shadow-modal flex flex-col
                   transition-transform duration-300 ease-smooth ${
                     animating ? "translate-x-0" : "translate-x-full"
                   }`}
      >
        {/* 1. Sticky Header */}
        <div className="flex items-center justify-between px-5 h-16 border-b border-line bg-surface-card shrink-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
              <Cpu className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 id="specDrawerTitle" className="font-display text-base font-bold text-ink truncate">
              Thông số kỹ thuật chi tiết
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink-muted hover:text-ink transition-colors cursor-pointer shrink-0"
            aria-label="Đóng bảng thông số kỹ thuật"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div
          ref={scrollAreaRef}
          className="flex-1 overflow-y-auto relative bg-canvas"
          onScroll={handleScrollActiveTab}
        >
          {/* 2. Preview Product Image */}
          <div
            ref={mainProductRef}
            id="specMainProduct"
            className="flex flex-col items-center justify-center py-7 px-6 bg-surface-card border-b border-line"
          >
            {productImage ? (
              <img
                src={productImage}
                alt={productName}
                className="w-44 h-44 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <div className="w-44 h-44 bg-canvas rounded-2xl flex items-center justify-center border border-line">
                <span className="text-ink-subtle text-xs">Không có hình ảnh</span>
              </div>
            )}
            <p className="mt-3.5 font-display text-sm font-bold text-ink text-center line-clamp-2 max-w-sm leading-snug">
              {productName}
            </p>
          </div>

          {/* Sticky Mini Product Header + Group Tabs */}
          <div className="sticky top-0 z-10 bg-surface-card border-b border-line">
            <div
              id="specStickyProduct"
              className="border-b border-line-subtle px-5 overflow-hidden transition-all duration-300 ease-smooth bg-surface-card"
              style={{
                maxHeight: stickyVisible ? "72px" : "0px",
                opacity: stickyVisible ? 1 : 0,
                paddingTop: stickyVisible ? "10px" : "0px",
                paddingBottom: stickyVisible ? "10px" : "0px",
              }}
            >
              <div className="flex items-center gap-3">
                {productImage && (
                  <img
                    src={productImage}
                    alt={productName}
                    className="w-12 h-12 object-contain rounded-xl bg-white border border-line shrink-0 p-1"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                )}
                <p className="font-display text-sm font-bold text-ink line-clamp-2 leading-snug">
                  {productName}
                </p>
              </div>
            </div>

            {specGroups.length > 0 && (
              <div
                id="specTabsContainer"
                ref={tabsContainerRef}
                className="flex gap-0 overflow-x-auto px-4 scrollbar-hide select-none"
                style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                onWheel={handleTabWheel}
              >
                {specGroups.map(([groupName], idx) => (
                  <button
                    key={groupName}
                    ref={(el) => (tabButtonRefs.current[idx] = el)}
                    type="button"
                    onClick={() => handleTabClick(idx)}
                    className={`shrink-0 px-3.5 py-3 text-xs whitespace-nowrap transition-colors border-b-2 cursor-pointer ${
                      activeTab === idx
                        ? "border-brand-700 text-brand-700 font-bold"
                        : "border-transparent text-ink-muted hover:text-ink font-medium"
                    }`}
                  >
                    {groupName}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 5. Spec Groups Table */}
          <div className="p-5 pb-12 space-y-5">
            {specGroups.length > 0 ? (
              specGroups.map(([groupName, specs], idx) => (
                <div
                  key={groupName}
                  ref={(el) => (groupRefs.current[idx] = el)}
                  className="scroll-mt-32 bg-surface-card border border-line rounded-2xl overflow-hidden"
                >
                  <div className="px-4 py-3 bg-surface-subtle border-b border-line">
                    <h3 className="font-display text-sm font-bold text-ink">{groupName}</h3>
                  </div>
                  <div className="divide-y divide-line-subtle">
                    {specs.map((spec, sIdx) => (
                      <div
                        key={spec.MaThongSo || sIdx}
                        className={`flex items-start gap-3 px-4 py-3 ${
                          sIdx % 2 === 1 ? "bg-canvas/60" : "bg-surface-card"
                        }`}
                      >
                        <span className="w-5/12 text-xs font-medium text-ink-muted leading-relaxed shrink-0">
                          {spec.TenThongSo}
                        </span>
                        <span className="w-7/12 text-xs sm:text-[13px] font-semibold text-ink leading-relaxed break-words">
                          {spec.GiaTri}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-16 text-ink-subtle text-sm">
                Thông số kỹ thuật đang được cập nhật...
              </div>
            )}
          </div>
        </div>
      </div>
    </>,
    document.body
  );
};

export default SpecDrawer;
