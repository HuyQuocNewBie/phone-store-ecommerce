import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import {
  Bot,
  SendHorizontal,
  Check,
  ChevronDown,
  RotateCcw,
  Mic,
  Smartphone,
  Scale,
  Ticket,
  Package,
  MessageSquareText,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ChatbotRichCards from './ChatbotRichCards';

/**
 * Tin nhắn chào mừng mặc định từ SmartZone AI
 */
const DEFAULT_WELCOME_MESSAGE = {
  id: 'welcome-msg',
  role: 'assistant',
  content:
    'Xin chào Quý khách! Em là Trợ lý AI SmartZone 24/7. Em có thể hỗ trợ tư vấn chọn mua điện thoại, so sánh cấu hình, tra cứu đơn hàng hoặc tìm voucher giảm giá. Quý khách cần hỗ trợ gì hôm nay ạ?',
  timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
  type: 'TEXT',
};

/**
 * Gợi ý câu hỏi nhanh (Quick Prompts)
 */
const QUICK_PROMPTS = [
  { text: 'Tư vấn iPhone dưới 20 triệu', icon: Smartphone },
  { text: 'So sánh iPhone 15 vs Galaxy S24', icon: Scale },
  { text: 'Mã giảm giá hot hôm nay', icon: Ticket },
  { text: 'Tra cứu đơn hàng gần đây', icon: Package },
];

const STORAGE_KEY = 'smartzone_chatbot_history';

const isMarkdownTableSeparator = (line = '') => {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
};

const parseMarkdownTableRow = (line = '') =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());

const parseMessageBlocks = (rawContent = '') => {
  if (!rawContent || typeof rawContent !== 'string') return [];

  const normalized = rawContent
    .replace(/\|\s+\|/g, '|\n|')
    .replace(/\|\|/g, '|\n|');

  const lines = normalized.split('\n');
  const blocks = [];
  let mdBuffer = [];

  const flushMarkdown = () => {
    const text = mdBuffer.join('\n').trim();
    if (text) {
      blocks.push({ type: 'markdown', content: text });
    }
    mdBuffer = [];
  };

  let i = 0;
  while (i < lines.length) {
    const currentLine = lines[i];
    const nextLine = i + 1 < lines.length ? lines[i + 1] : '';

    if (isMarkdownTableSeparator(currentLine)) {
      i += 1;
      continue;
    }

    if (currentLine.includes('|') && isMarkdownTableSeparator(nextLine)) {
      let headerLine = currentLine;
      const trimmedHeader = currentLine.trim();

      if (!trimmedHeader.startsWith('|')) {
        const firstPipeIdx = currentLine.indexOf('|');
        const prefixText = currentLine.slice(0, firstPipeIdx).trim();
        if (prefixText) {
          mdBuffer.push(prefixText);
        }
        headerLine = currentLine.slice(firstPipeIdx);
      }

      flushMarkdown();

      const headers = parseMarkdownTableRow(headerLine);
      const rows = [];
      i += 2;

      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        if (isMarkdownTableSeparator(rowLine)) {
          i += 1;
          continue;
        }
        rows.push(parseMarkdownTableRow(rowLine));
        i += 1;
      }

      if (headers.length >= 2) {
        blocks.push({ type: 'table', headers, rows });
      }
      continue;
    }

    mdBuffer.push(currentLine);
    i += 1;
  }

  flushMarkdown();
  return blocks;
};

const MARKDOWN_COMPONENTS = {
  p: ({ node, ...props }) => (
    <p className="mb-2 last:mb-0 leading-relaxed text-ink" {...props} />
  ),
  ul: ({ node, ...props }) => (
    <ul className="list-disc pl-4 space-y-1 my-1.5 leading-relaxed text-ink-secondary" {...props} />
  ),
  ol: ({ node, ...props }) => (
    <ol className="list-decimal pl-4 space-y-1 my-1.5 leading-relaxed text-ink-secondary" {...props} />
  ),
  li: ({ node, ...props }) => <li className="leading-relaxed" {...props} />,
  strong: ({ node, ...props }) => (
    <strong className="font-semibold text-ink" {...props} />
  ),
  em: ({ node, ...props }) => <em className="italic" {...props} />,
  code: ({ node, inline, ...props }) => (
    <code
      className="bg-canvas border border-line text-brand-700 px-1.5 py-0.5 rounded text-[12px] font-mono"
      {...props}
    />
  ),
  a: ({ node, ...props }) => (
    <a
      className="text-brand-700 underline font-medium hover:text-brand-800"
      target="_blank"
      rel="noopener noreferrer"
      {...props}
    />
  ),
};

const INLINE_CELL_MARKDOWN_COMPONENTS = {
  p: ({ node, ...props }) => <span {...props} />,
  strong: ({ node, ...props }) => <strong className="font-semibold text-ink" {...props} />,
  em: ({ node, ...props }) => <em className="italic" {...props} />,
  code: ({ node, inline, ...props }) => (
    <code
      className="bg-surface-subtle border border-line text-brand-700 px-1 py-0.5 rounded text-[11px] font-mono"
      {...props}
    />
  ),
};

const renderAssistantMarkdown = (content) => {
  const blocks = parseMessageBlocks(content);
  return blocks.map((block, idx) => {
    if (block.type === 'table') {
      return (
        <div
          key={`md-table-${idx}`}
          className="my-2 overflow-x-auto rounded-xl border border-line bg-canvas"
        >
          <table className="w-full border-collapse text-xs">
            <thead className="bg-surface-subtle text-ink-secondary">
              <tr>
                {block.headers.map((header, hIdx) => (
                  <th
                    key={hIdx}
                    className="border-b border-r last:border-r-0 border-line px-2.5 py-1.5 text-left font-semibold"
                  >
                    <ReactMarkdown components={INLINE_CELL_MARKDOWN_COMPONENTS}>
                      {header}
                    </ReactMarkdown>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line-subtle">
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-surface-card' : 'bg-canvas/50'}>
                  {block.headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="border-r last:border-r-0 border-line-subtle px-2.5 py-1.5 align-top text-ink-secondary"
                    >
                      <ReactMarkdown components={INLINE_CELL_MARKDOWN_COMPONENTS}>
                        {row[cIdx] || ''}
                      </ReactMarkdown>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    return (
      <ReactMarkdown key={`md-block-${idx}`} components={MARKDOWN_COMPONENTS}>
        {block.content}
      </ReactMarkdown>
    );
  });
};

const ChatbotWidget = ({ user: propUser, token: propToken }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const authContext = useAuth();
  const user = propUser !== undefined ? propUser : authContext?.user;
  const token =
    propToken !== undefined
      ? propToken
      : authContext?.token || localStorage.getItem('token') || localStorage.getItem('accessToken');

  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedVoucher, setCopiedVoucher] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceDoneStatus, setVoiceDoneStatus] = useState(false);
  const [mobileViewportStyle, setMobileViewportStyle] = useState(null);

  const recognitionRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const baseInputBeforeVoiceRef = useRef('');

  const clearSilenceTimer = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  const startSilenceTimer = (delayMs = 1200) => {
    clearSilenceTimer();
    silenceTimerRef.current = setTimeout(() => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          try {
            recognitionRef.current.abort();
          } catch {
            // ignore
          }
        }
      }
      setIsListening(false);
    }, delayMs);
  };

  const createWelcomeMessage = () => {
    const customerName = user?.HoTen || user?.TaiKhoan;
    return {
      id: 'welcome-msg',
      role: 'assistant',
      content: customerName
        ? `Xin chào ${customerName}! Em là Trợ lý AI SmartZone 24/7. Em có thể hỗ trợ tra cứu đơn hàng, tư vấn chọn mua điện thoại hoặc tìm voucher giảm giá cho anh/chị. Em có thể hỗ trợ gì ạ?`
        : DEFAULT_WELCOME_MESSAGE.content,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      type: 'TEXT',
    };
  };

  const [messages, setMessages] = useState(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fallback
    }
    return [createWelcomeMessage()];
  });

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch (e) {
      console.warn('[ChatbotWidget] Không thể lưu lịch sử chat:', e);
    }
  }, [messages]);

  const scrollToBottom = (behavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    return () => {
      clearSilenceTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen && isListening) {
      clearSilenceTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      setIsListening(false);
    }
  }, [isOpen, isListening]);

  // Đóng cửa sổ chat khi nhấn Escape
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  // Tự động co giãn khung chat theo visualViewport khi bàn phím ảo Mobile bật lên
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || !window.visualViewport) {
      setMobileViewportStyle(null);
      return undefined;
    }

    const updateViewport = () => {
      if (window.innerWidth >= 640) {
        setMobileViewportStyle(null);
        return;
      }
      const vv = window.visualViewport;
      const keyboardHeight = window.innerHeight - vv.height;
      if (keyboardHeight > 110) {
        const availableHeight = Math.max(260, Math.floor(vv.height - 16));
        const bottomOffset = Math.max(
          8,
          Math.floor(window.innerHeight - (vv.height + vv.offsetTop) + 8)
        );
        setMobileViewportStyle({
          height: `${availableHeight}px`,
          maxHeight: `${availableHeight}px`,
          bottom: `${bottomOffset}px`,
        });
      } else {
        setMobileViewportStyle(null);
      }
    };

    updateViewport();
    window.visualViewport.addEventListener('resize', updateViewport);
    window.visualViewport.addEventListener('scroll', updateViewport);
    return () => {
      window.visualViewport?.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('scroll', updateViewport);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      scrollToBottom('auto');
      // Chỉ tự focus ô nhập trên desktop để tránh bật bàn phím ảo ngoài ý muốn trên Mobile
      if (typeof window !== 'undefined' && window.innerWidth >= 640) {
        const timer = setTimeout(() => {
          inputRef.current?.focus();
        }, 240);
        return () => clearTimeout(timer);
      }
    }
    return undefined;
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      scrollToBottom('smooth');
    }
  }, [messages, isLoading, isOpen]);

  const handleClearHistory = () => {
    setMessages([createWelcomeMessage()]);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    toast.success('Đã làm mới cuộc trò chuyện!');
  };

  const handleCopyVoucher = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedVoucher(code);
    toast.success(`Đã sao chép mã: ${code}`);
    setTimeout(() => {
      setCopiedVoucher(null);
    }, 2000);
  };

  const handleSendMessage = async (textToSend) => {
    const text = (textToSend || inputValue).trim();
    if (!text || isLoading) return;

    if (isListening) {
      clearSilenceTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      setIsListening(false);
    }

    const userMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInputValue('');
    setIsLoading(true);
    setVoiceDoneStatus(false);

    const controller = new AbortController();
    const safetyTimer = setTimeout(() => {
      controller.abort();
      setIsLoading(false);
    }, 20000);

    try {
      const conversationHistory = messages
        .filter((m) => m.id !== 'welcome-msg')
        .map((m) => ({
          role: m.role === 'user' ? 'user' : 'model',
          content: m.content,
        }));

      const headers = {};
      const authToken =
        token || localStorage.getItem('token') || localStorage.getItem('accessToken');
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }

      const response = await api.post(
        '/chatbot/message',
        {
          message: text,
          conversationHistory,
          user: user
            ? {
                MaNguoiDung: user.MaNguoiDung,
                HoTen: user.HoTen,
                SoDienThoai: user.SoDienThoai,
                Email: user.Email,
              }
            : undefined,
        },
        {
          headers,
          timeout: 20000,
          signal: controller.signal,
        }
      );

      const resData = response.data || {};
      const aiReply =
        resData.reply ||
        'Dạ SmartZone đã ghi nhận thông tin và đang xử lý yêu cầu của Quý khách ạ.';

      const aiMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: aiReply,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        type: resData.type || 'TEXT',
        data: resData.data || null,
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (error) {
      const isConnectionError =
        !error.response ||
        error.code === 'ECONNABORTED' ||
        error.code === 'ERR_CANCELED' ||
        error.name === 'CanceledError';

      const errorMsg = isConnectionError
        ? 'Không thể kết nối tới máy chủ SmartZone. Vui lòng kiểm tra kết nối và thử gửi lại nhé!'
        : error.response?.data?.reply || 'Hệ thống AI đang bảo trì, vui lòng quay lại sau!';

      const fallbackAiMessage = {
        id: `ai-error-${Date.now()}`,
        role: 'assistant',
        content: errorMsg,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        type: 'TEXT',
        isError: true,
        retryText: isConnectionError ? text : undefined,
      };

      setMessages((prev) => [...prev, fallbackAiMessage]);
    } finally {
      clearTimeout(safetyTimer);
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleToggleVoice = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      toast.error('Trình duyệt không hỗ trợ nhận diện giọng nói (Web Speech API)');
      return;
    }

    if (isListening) {
      clearSilenceTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          try {
            recognitionRef.current.abort();
          } catch {
            // ignore
          }
        }
      }
      setIsListening(false);
      setVoiceDoneStatus(false);
      return;
    }

    try {
      baseInputBeforeVoiceRef.current = inputValue.trim();

      const recognition = new SpeechRecognition();
      recognition.lang = 'vi-VN';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
        startSilenceTimer(1200);
      };

      recognition.onspeechstart = () => {
        clearSilenceTimer();
      };

      recognition.onspeechend = () => {
        startSilenceTimer(1200);
      };

      recognition.onsoundend = () => {
        startSilenceTimer(1200);
      };

      recognition.onresult = (event) => {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i];
          const transcript = item?.[0]?.transcript || '';
          if (item.isFinal) {
            finalTranscript += ' ' + transcript;
          } else {
            interimTranscript += ' ' + transcript;
          }
        }

        const combinedVoice = [finalTranscript.trim(), interimTranscript.trim()]
          .filter(Boolean)
          .join(' ')
          .trim();

        if (combinedVoice) {
          const prefix = baseInputBeforeVoiceRef.current;
          setInputValue(prefix ? `${prefix} ${combinedVoice}` : combinedVoice);
          setTimeout(() => {
            inputRef.current?.focus();
          }, 50);
        }

        startSilenceTimer(1200);
      };

      recognition.onerror = (event) => {
        clearSilenceTimer();
        setIsListening(false);
        const errType = event.error;
        console.warn('[SpeechRecognition] Lỗi nhận diện giọng nói:', errType);

        if (errType === 'not-allowed') {
          toast.error(
            'Quyền truy cập micro bị từ chối hoặc bị chặn bởi trình duyệt (Brave Shields/Chrome). Vui lòng nhấn vào biểu tượng ổ khóa/lá chắn trên thanh địa chỉ và bật Micro!',
            { id: 'mic-not-allowed', duration: 6000 }
          );
        } else if (errType === 'service-not-allowed') {
          toast.error(
            'Trình duyệt chặn dịch vụ nhận diện giọng nói (Brave Shields). Vui lòng tắt Khiên chắn Brave cho trang này hoặc cấp quyền micro!',
            { id: 'mic-service-not-allowed', duration: 6000 }
          );
        } else if (errType === 'audio-capture') {
          toast.error('Không tìm thấy thiết bị thu âm (micro). Vui lòng kiểm tra lại phần cứng!', {
            id: 'mic-audio-capture',
          });
        } else if (errType === 'network') {
          toast.error(
            'Trình duyệt Brave/Firefox bị chặn kết nối nhận diện giọng nói Google. Vui lòng chuyển sang Chrome/Edge hoặc gõ phím!',
            { id: 'mic-network', duration: 7000 }
          );
        } else if (errType === 'no-speech' || errType === 'aborted') {
          // Bỏ qua im lặng
        } else {
          toast.error(`Lỗi nhận diện giọng nói: ${errType || 'Vui lòng thử lại'}`, {
            id: 'mic-general-error',
          });
        }
      };

      recognition.onend = () => {
        clearSilenceTimer();
        setIsListening(false);
        setInputValue((prev) => {
          if (prev && prev.trim()) {
            setVoiceDoneStatus(true);
            setTimeout(() => setVoiceDoneStatus(false), 2500);
          }
          return prev;
        });
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      clearSilenceTimer();
      setIsListening(false);
      console.error('[SpeechRecognition] Lỗi khởi động:', err);

      const errName = err.name || '';
      const errMsg = err.message || '';
      if (
        errName === 'NotAllowedError' ||
        errName === 'SecurityError' ||
        errMsg.toLowerCase().includes('not-allowed') ||
        errMsg.toLowerCase().includes('permission denied')
      ) {
        toast.error(
          'Quyền truy cập micro bị chặn (Brave/Chrome). Vui lòng cấp quyền micro trên thanh địa chỉ trình duyệt!',
          { id: 'mic-not-allowed', duration: 6000 }
        );
      } else {
        toast.error('Không thể kích hoạt nhận diện giọng nói. Vui lòng kiểm tra lại quyền trình duyệt!');
      }
    }
  };

  if (location.pathname.startsWith('/admin')) {
    return null;
  }

  // Tránh che thanh hành động cố định dưới màn hình Mobile trên trang chi tiết sản phẩm
  const isProductDetailRoute = /^\/products\/[^/]+$/.test(location.pathname);

  const handleWidgetNavigate = (to, options) => {
    navigate(to, options);
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setIsOpen(false);
    }
  };

  void copiedVoucher;

  return (
    <>
      {/* Backdrop nhẹ trên Mobile khi mở Chat */}
      <div
        aria-hidden="true"
        onClick={() => setIsOpen(false)}
        className={`fixed inset-0 z-[105] bg-ink/30 sm:hidden transition-opacity duration-300 ease-smooth ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* ─── 1. CỬA SỔ HỘI THOẠI SMARTZONE AI ─── */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cửa sổ trò chuyện SmartZone AI"
        aria-hidden={!isOpen}
        style={mobileViewportStyle || undefined}
        className={`fixed inset-x-3 bottom-3 h-[78vh] max-h-[calc(100dvh-1.5rem)]
          sm:inset-x-auto sm:bottom-24 sm:right-6 sm:w-[380px] md:w-[410px] sm:h-[560px] sm:max-h-[82vh]
          z-[110] flex flex-col bg-surface-card rounded-2xl shadow-modal border border-line overflow-hidden
          transition-all duration-300 ease-smooth origin-bottom sm:origin-bottom-right
          ${
            isOpen
              ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 scale-95 translate-y-4 pointer-events-none'
          }
        `}
      >
        {/* Header */}
        <header className="px-4 py-3 bg-brand-800 text-white flex items-center justify-between gap-3 select-none shrink-0 border-b border-brand-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <div className="w-10 h-10 rounded-xl bg-brand-700 border border-white/20 flex items-center justify-center">
                <Bot className="w-5 h-5 text-white" aria-hidden="true" />
              </div>
              <span
                className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-status-success border-2 border-brand-800"
                title="Đang trực tuyến"
              />
            </div>

            <div className="min-w-0">
              <h3 className="font-display font-bold text-sm text-white truncate tracking-tight">
                Trợ lý AI SmartZone
              </h3>
              <p className="text-[11px] text-brand-100 flex items-center gap-1.5 truncate mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-status-success-border animate-pulse shrink-0" />
                <span className="truncate">Trực tuyến · Tư vấn &amp; Tra cứu 24/7</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleClearHistory}
              title="Làm mới hội thoại"
              aria-label="Làm mới hội thoại"
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors duration-300 ease-smooth flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              title="Thu gọn"
              aria-label="Thu gọn trợ lý AI"
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors duration-300 ease-smooth flex items-center justify-center cursor-pointer"
            >
              <ChevronDown className="w-4 h-4 hidden sm:block" aria-hidden="true" />
              <X className="w-4 h-4 sm:hidden" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Body — Danh sách tin nhắn */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar p-4 space-y-3.5 bg-canvas text-ink text-[13px]">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const hasRichContent =
              !isUser &&
              msg.type &&
              msg.type !== 'TEXT' &&
              (msg.data !== undefined && msg.data !== null
                ? true
                : msg.type === 'PRODUCT_LIST' || msg.type === 'PRODUCTS');

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} w-full animate-fade-in-up`}
              >
                {/* Bong bóng tin nhắn chính */}
                <div
                  className={`flex items-end gap-2 max-w-[88%] ${
                    isUser ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  {!isUser && (
                    <div className="w-7 h-7 rounded-xl bg-brand-700 text-white flex items-center justify-center shrink-0 mb-0.5">
                      <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                  )}

                  <div
                    className={`px-3.5 py-2.5 text-[13px] leading-relaxed break-words min-w-0 ${
                      isUser
                        ? 'bg-brand-700 text-white rounded-2xl rounded-br-xs'
                        : msg.isError
                          ? 'bg-status-danger-bg text-status-danger-text rounded-2xl rounded-bl-xs border border-status-danger-border'
                          : 'bg-surface-card text-ink rounded-2xl rounded-bl-xs border border-line'
                    }`}
                  >
                    {msg.content &&
                      (isUser ? (
                        <p className="whitespace-pre-line font-normal leading-relaxed">
                          {msg.content}
                        </p>
                      ) : (
                        <div className="text-[13px] text-ink font-normal leading-relaxed break-words">
                          {renderAssistantMarkdown(msg.content)}
                        </div>
                      ))}

                    {msg.isError && msg.retryText && (
                      <div className="mt-2 pt-2 border-t border-status-danger-border/60">
                        <button
                          type="button"
                          onClick={() => handleSendMessage(msg.retryText)}
                          disabled={isLoading}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-700 bg-surface-card hover:bg-brand-50 border border-brand-200 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors duration-300 ease-smooth cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Thử gửi lại</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Khối Rich Cards tách khỏi bong bóng chữ để tránh lồng card */}
                {hasRichContent && (
                  <div className="w-full pl-9 mt-2 min-w-0">
                    <ChatbotRichCards
                      type={msg.type}
                      data={msg.data}
                      onNavigate={handleWidgetNavigate}
                      onCopyVoucher={handleCopyVoucher}
                      onSelectPrompt={handleSendMessage}
                    />
                  </div>
                )}

                <span
                  className={`text-[10px] text-ink-subtle mt-1 px-1 select-none tabular-nums ${
                    isUser ? 'mr-1' : 'ml-9'
                  }`}
                >
                  {msg.timestamp}
                </span>
              </div>
            );
          })}

          {/* Typing Indicator — 3 chấm chuyển động mượt */}
          {isLoading && (
            <div className="flex items-end gap-2 max-w-[85%] animate-fade-in">
              <div className="w-7 h-7 rounded-xl bg-brand-700 text-white flex items-center justify-center shrink-0 mb-0.5">
                <Bot className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
              <div className="px-3.5 py-2.5 bg-surface-card text-ink rounded-2xl rounded-bl-xs border border-line flex items-center gap-2">
                <div className="flex items-center gap-1" aria-hidden="true">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-brand-600 animate-typing-dot"
                    style={{ animationDelay: '0ms' }}
                  />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-brand-600 animate-typing-dot"
                    style={{ animationDelay: '160ms' }}
                  />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-brand-600 animate-typing-dot"
                    style={{ animationDelay: '320ms' }}
                  />
                </div>
                <span className="text-[11px] text-ink-muted font-medium">
                  SmartZone AI đang phản hồi...
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Footer — Quick Prompts cuộn ngang + Input + Voice + Send */}
        <footer className="p-3 bg-surface-card border-t border-line flex flex-col gap-2 shrink-0">
          {/* Dải chip gợi ý nhanh cuộn ngang gọn gàng phía trên ô nhập */}
          {!isListening && (
            <div
              aria-label="Gợi ý câu hỏi nhanh"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
            >
              {QUICK_PROMPTS.map(({ text, icon: PromptIcon }, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleSendMessage(text)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-line bg-canvas hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 ease-smooth text-xs font-medium text-ink-secondary whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <PromptIcon className="w-3.5 h-3.5 text-brand-700 shrink-0" aria-hidden="true" />
                  <span>{text}</span>
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="bg-canvas border border-line-strong focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-500/20 focus-within:bg-surface-card rounded-xl pl-3.5 pr-1.5 py-1.5 transition-all duration-300 ease-smooth flex items-center gap-1.5"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={() => setTimeout(() => scrollToBottom('smooth'), 180)}
              disabled={isLoading}
              aria-label="Nhập câu hỏi cho trợ lý AI SmartZone"
              placeholder={
                isListening ? 'Đang lắng nghe bạn nói...' : 'Hỏi tư vấn điện thoại, đơn hàng...'
              }
              className="flex-1 bg-transparent border-none focus:outline-none text-base sm:text-sm placeholder:text-ink-subtle text-ink disabled:opacity-60 min-w-0"
            />

            <button
              type="button"
              onClick={handleToggleVoice}
              disabled={isLoading}
              aria-label={
                isListening ? 'Dừng thu âm (Tự động dừng khi ngưng nói)' : 'Nhập bằng giọng nói'
              }
              title={
                isListening ? 'Đang lắng nghe... Bấm để dừng' : 'Nói vào Micro (Tiếng Việt)'
              }
              className={`w-9 h-9 rounded-lg transition-colors duration-300 ease-smooth flex items-center justify-center shrink-0 cursor-pointer ${
                isListening
                  ? 'bg-status-danger-bg text-status-danger-strong border border-status-danger-border'
                  : 'text-ink-muted hover:text-brand-700 hover:bg-brand-50'
              }`}
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              aria-label="Gửi tin nhắn"
              title="Gửi câu hỏi"
              className="w-9 h-9 bg-brand-700 hover:bg-brand-800 active:scale-95 text-white rounded-lg transition-all duration-300 ease-smooth flex items-center justify-center shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <SendHorizontal className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <div className="flex items-center justify-between px-1 text-[11px] text-ink-subtle select-none">
            <span className="flex items-center gap-1">
              {isListening ? (
                <span className="text-status-danger-text font-medium flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-status-danger inline-block animate-pulse" />
                  Đang thu âm...
                </span>
              ) : voiceDoneStatus ? (
                <span className="text-status-success-text font-medium flex items-center gap-1">
                  <Check className="w-3 h-3" aria-hidden="true" />
                  Đã nhận diện xong
                </span>
              ) : (
                'SmartZone AI Assistant'
              )}
            </span>
            <span className="hidden sm:inline">Nhấn Enter để gửi</span>
          </div>
        </footer>
      </div>

      {/* ─── 2. FLOATING TRIGGER ─── */}
      <button
        type="button"
        id="btn-chatbot-widget-fab"
        aria-label={isOpen ? 'Thu nhỏ SmartZone AI' : 'Mở Trợ lý AI SmartZone'}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`fixed right-3.5 sm:right-6 z-[95] h-12 sm:h-[52px] rounded-2xl bg-brand-700 hover:bg-brand-800 active:scale-95 text-white flex items-center justify-center gap-2 shadow-popover hover:shadow-modal hover:-translate-y-0.5 transition-all duration-300 ease-smooth cursor-pointer ${
          isProductDetailRoute ? 'bottom-[84px] md:bottom-6' : 'bottom-5 sm:bottom-6'
        } ${
          isOpen
            ? 'w-12 sm:w-[52px] opacity-0 scale-75 pointer-events-none sm:opacity-100 sm:scale-100 sm:pointer-events-auto'
            : 'w-12 md:w-auto md:px-4 opacity-100 scale-100 pointer-events-auto'
        }`}
      >
        {!isOpen && (
          <span
            className="absolute -top-1 -right-1 flex h-3.5 w-3.5"
            title="Trợ lý AI sẵn sàng"
          >
            <span className="animate-pulse relative inline-flex h-3.5 w-3.5 rounded-full bg-status-success border-2 border-surface-card" />
          </span>
        )}
        {isOpen ? (
          <ChevronDown className="w-5 h-5" aria-hidden="true" />
        ) : (
          <>
            <MessageSquareText className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline font-display text-xs font-bold whitespace-nowrap">
              Trợ lý AI
            </span>
          </>
        )}
      </button>
    </>
  );
};

export default ChatbotWidget;
