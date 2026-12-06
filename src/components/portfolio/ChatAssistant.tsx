import { useState, useRef, useEffect } from "react";
import { useCMSData } from "@/context/CMSContext";
import { MessageSquare, X, Send, Bot, User, Loader2, ExternalLink, Trash2, Copy, Check } from "lucide-react";
import { getChatResponse } from "@/services/chatService";
import { motion, AnimatePresence, useDragControls } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface Message {
  role: "user" | "bot";
  content: string;
}

const QUICK_BUTTONS = [
  "Show me your projects",
  "What skills do you have?",
  "Tell me about your experience",
  "How can I contact you?",
];

const renderContent = (text: string) => (
  <div className="space-y-1.5 break-words">
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        h1: ({ children }) => (
          <h3 className="text-[13.5px] font-bold text-foreground mt-2 first:mt-0 mb-1">{children}</h3>
        ),
        h2: ({ children }) => (
          <h4 className="text-[13px] font-bold text-foreground mt-2 first:mt-0 mb-1">{children}</h4>
        ),
        h3: ({ children }) => (
          <h5 className="text-[12.5px] font-semibold text-foreground mt-1.5 first:mt-0 mb-0.5">{children}</h5>
        ),
        h4: ({ children }) => (
          <h6 className="text-[12px] font-semibold text-foreground mt-1.5 first:mt-0 mb-0.5">{children}</h6>
        ),
        p: ({ children }) => <p className="leading-relaxed mb-1 last:mb-0">{children}</p>,
        ul: ({ children }) => <ul className="list-disc pl-4 space-y-0.5 my-1">{children}</ul>,
        ol: ({ children }) => <ol className="list-decimal pl-4 space-y-0.5 my-1">{children}</ol>,
        li: ({ children }) => <li className="leading-relaxed">{children}</li>,
        strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
        blockquote: ({ children }) => (
          <blockquote className="border-l-2 border-primary/50 pl-2.5 text-muted-foreground italic my-1">
            {children}
          </blockquote>
        ),
        code: ({ className, children }) => {
          const isBlock = Boolean(className);
          if (isBlock) {
            return (
              <code className="block font-mono text-[11px] bg-background/90 border border-border rounded p-2 overflow-x-auto my-1">
                {children}
              </code>
            );
          }
          return (
            <code className="font-mono text-[11px] bg-background/80 border border-border/60 rounded px-1 py-0.5 text-foreground">
              {children}
            </code>
          );
        },
        pre: ({ children }) => <pre className="my-1">{children}</pre>,
        a: ({ href, children }) => {
          const safeHref = href && /^(https?:\/\/|mailto:)/i.test(href) ? href : undefined;
          if (!safeHref) return <span>{children}</span>;
          return (
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary font-medium hover:underline inline-flex items-center gap-0.5 mr-1 break-words"
            >
              {children}
              <ExternalLink size={10} className="shrink-0 opacity-75" />
            </a>
          );
        },
      }}
    >
      {text}
    </ReactMarkdown>
  </div>
);

const ChatAssistant = () => {
  const settings = useCMSData(d => d.settings);
  const [isOpen, setIsOpen] = useState(false);
  const initialMessage: Message = { role: "bot", content: "Hi! I'm an AI assistant for this portfolio. Ask me about projects, skills, experience, or anything else!" };
  const [messages, setMessages] = useState<Message[]>([initialMessage]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [dimensions, setDimensions] = useState({ w: 360, h: 520 });
  const [isResizing, setIsResizing] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleCopyMessage = async (idx: number, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // Clipboard API fallback ignored if denied
    }
  };
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const constraintsRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const chatGeom = useRef({ x: 0, y: 0 });
  const resizeRef = useRef({ active: false, startW: 0, startH: 0, startX: 0, startY: 0 });
  const dragControls = useDragControls();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  // Two-Finger Touch (Touchscreen/Tablet) & Two-Finger Swipe (Trackpad) translation listener
  useEffect(() => {
    const panel = chatRef.current;
    if (!panel) return;

    let touchStart = { active: false, x: 0, y: 0, startX: 0, startY: 0 };

    const handleTouchStartRaw = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        touchStart = {
          active: true,
          x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
          y: (e.touches[0].clientY + e.touches[1].clientY) / 2,
          startX: chatGeom.current.x,
          startY: chatGeom.current.y,
        };
        e.preventDefault();
      }
    };

    const handleTouchMoveRaw = (e: TouchEvent) => {
      if (!touchStart.active || e.touches.length !== 2) return;
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      
      const deltaX = midX - touchStart.x;
      const deltaY = midY - touchStart.y;

      chatGeom.current.x = touchStart.startX + deltaX;
      chatGeom.current.y = touchStart.startY + deltaY;

      panel.style.transform = `translate3d(${chatGeom.current.x}px, ${chatGeom.current.y}px, 0)`;
      e.preventDefault();
    };

    const handleTouchEndRaw = () => {
      touchStart.active = false;
    };

    const header = panel.querySelector('.cursor-grab');
    const handleWheelRaw = (e: WheelEvent) => {
      e.preventDefault();
      
      chatGeom.current.x += e.deltaX * 0.85;
      chatGeom.current.y += e.deltaY * 0.85;
      
      panel.style.transform = `translate3d(${chatGeom.current.x}px, ${chatGeom.current.y}px, 0)`;
    };

    panel.addEventListener('touchstart', handleTouchStartRaw, { passive: false });
    panel.addEventListener('touchmove', handleTouchMoveRaw, { passive: false });
    panel.addEventListener('touchend', handleTouchEndRaw);
    
    if (header) {
      header.addEventListener('wheel', handleWheelRaw, { passive: false });
    }

    return () => {
      panel.removeEventListener('touchstart', handleTouchStartRaw);
      panel.removeEventListener('touchmove', handleTouchMoveRaw);
      panel.removeEventListener('touchend', handleTouchEndRaw);
      if (header) {
        header.removeEventListener('wheel', handleWheelRaw);
      }
    };
  }, [isOpen]);

  const onResizeStart = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsResizing(true);
    resizeRef.current = {
      active: true,
      startW: dimensions.w,
      startH: dimensions.h,
      startX: e.clientX,
      startY: e.clientY
    };
  };

  const onResizeMove = (e: React.PointerEvent) => {
    if (!resizeRef.current.active) return;
    const dx = resizeRef.current.startX - e.clientX;
    const dy = resizeRef.current.startY - e.clientY;
    const newW = Math.max(300, Math.min(600, resizeRef.current.startW + dx));
    const newH = Math.max(400, Math.min(800, resizeRef.current.startH + dy));
    setDimensions({ w: newW, h: newH });
  };

  const onResizeEnd = () => {
    resizeRef.current.active = false;
    setIsResizing(false);
  };

  const handleSend = async (text: string) => {
    if (!text.trim() || isTyping || isStreaming) return;
    const history = messages.slice(1).map((m) => ({
      role: (m.role === "bot" ? "assistant" : "user") as "user" | "assistant",
      content: m.content,
    }));
    setMessages(prev => [...prev, { role: "user", content: text }]);
    setInput("");
    setIsTyping(true);
    setIsStreaming(true);

    let streamedIntoMessage = false;
    try {
      const response = await getChatResponse(
        text,
        settings?.chatbotWorkMode,
        settings?.chatbotMaxTokens,
        settings?.chatbotModel,
        settings?.chatbotBaseUrl,
        history,
        (partialText) => {
          const isFirstChunk = !streamedIntoMessage;
          streamedIntoMessage = true;
          setMessages((prev) => {
            if (isFirstChunk) {
              return [...prev, { role: "bot", content: partialText }];
            }
            const next = [...prev];
            next[next.length - 1] = { role: "bot", content: partialText };
            return next;
          });
          setIsTyping(false);
        }
      );

      if (!streamedIntoMessage) {
        setMessages(prev => [...prev, { role: "bot", content: response }]);
      } else {
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = { role: "bot", content: response };
          return next;
        });
      }
    } catch {
      setMessages(prev => [...prev, { role: "bot", content: "Sorry, I'm having trouble right now. Please try again." }]);
    } finally {
      setIsTyping(false);
      setIsStreaming(false);
    }
  };

  const clearChat = () => {
    setMessages([initialMessage]);
  };

  const lastMessage = messages[messages.length - 1];
  const showSuggestions = !isTyping && !isStreaming && lastMessage?.role === 'bot';

  return (
    <>
      {/* Drag Constraints Layer */}
      <div ref={constraintsRef} className="fixed inset-4 sm:inset-10 pointer-events-none z-[100]" />

      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={chatRef}
            drag
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={constraintsRef}
            dragMomentum={false}
            initial={{ opacity: 0, scale: 0.95, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 30 }}
            style={{ 
              width: dimensions.w, 
              height: dimensions.h,
              position: 'fixed',
              bottom: 24,
              right: 24,
              zIndex: 101,
              originX: "calc(100% - 24px)",
              originY: "bottom"
            }}
            data-lenis-prevent
            className="no-text-effect max-w-[calc(100vw-48px)] max-h-[calc(100vh-140px)] bg-card border border-border rounded-lg shadow-2xl flex flex-col overflow-hidden pointer-events-auto select-none"
          >
            {/* Header - Drag Handle */}
            <div 
              onPointerDown={(e) => dragControls.start(e)}
              className="flex items-center justify-between px-4 py-3 border-b border-border bg-secondary/40 cursor-grab active:cursor-grabbing shrink-0"
            >
              <div className="flex items-center gap-2.5">
                <div className="size-8 rounded-md bg-secondary border border-border flex items-center justify-center">
                  <Bot size={16} className="text-primary" />
                </div>
                <div>
                  <p className="text-sm font-bold !text-foreground tracking-tight" style={{color: 'inherit'}} data-no-hover>AI Assistant</p>
                  <p className="text-[9px] font-semibold flex items-center gap-1 uppercase tracking-widest text-muted-foreground" data-no-hover>
                    <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                      (settings?.chatbotWorkMode || 'auto') === 'offline' ? 'bg-amber-500' : 'bg-green-500'
                    }`} />
                    <span className={
                      (settings?.chatbotWorkMode || 'auto') === 'offline' ? 'text-amber-500' : 'text-green-500'
                    }>
                      {settings?.chatbotWorkMode || 'auto'}
                    </span>
                    <span className="opacity-40">|</span>
                    <span className="lowercase truncate max-w-[120px] font-medium text-muted-foreground/80" title={settings?.chatbotModel || 'Server .env default'}>
                      {settings?.chatbotModel || (settings?.chatbotBaseUrl?.includes('groq') ? 'groq-fast' : 'auto-rag')}
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 relative z-10">
                <button 
                  onClick={clearChat}
                  title="Clear Chat"
                  className="!text-muted-foreground hover:!text-destructive transition-colors p-1.5 rounded-xl hover:bg-destructive/5"
                >
                  <Trash2 size={18} />
                </button>
                <button 
                  onClick={() => setIsOpen(false)} 
                  className="!text-muted-foreground hover:!text-destructive transition-colors p-1.5 rounded-xl hover:bg-destructive/5"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Content Area */}
            <div className={`flex-1 flex flex-col overflow-hidden relative ${isResizing ? 'pointer-events-none' : ''}`}>
              <div
                ref={scrollRef}
                data-lenis-prevent="true"
                aria-live="polite"
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 flex flex-col gap-4 scroll-smooth select-text"
              >
                {messages.map((m, i) => (
                  <div key={i} className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
                    <div className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border ${m.role === "user" ? "bg-foreground text-background border-foreground" : "bg-secondary text-foreground border-border"}`}>
                      {m.role === "user" ? <User size={13} /> : <Bot size={13} />}
                    </div>
                    <div className={`max-w-[85%] px-3.5 py-2.5 rounded-lg text-[13px] leading-relaxed relative group ${
                      m.role === "user" ? "bg-foreground text-background" : "bg-secondary text-foreground border border-border"
                    }`}>
                      {m.role === "bot" ? renderContent(m.content) : m.content}
                      {isStreaming && m.role === "bot" && i === messages.length - 1 && (
                        <span
                          aria-hidden="true"
                          className="inline-block w-1.5 h-3.5 ml-1 align-middle bg-primary animate-pulse rounded-[1px]"
                        />
                      )}
                      {m.role === "bot" && i > 0 && !(isStreaming && i === messages.length - 1) && (
                        <button
                          type="button"
                          onClick={() => void handleCopyMessage(i, m.content)}
                          aria-label="Copy response"
                          className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-mono text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                        >
                          {copiedIdx === i ? (
                            <>
                              <Check size={10} className="text-primary" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy size={10} />
                              Copy
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                
                {isTyping && (
                  <div className="flex gap-3 animate-in fade-in slide-in-from-bottom-2">
                    <div className="w-8 h-8 rounded-2xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                      <Loader2 size={14} className="animate-spin" />
                    </div>
                    <div className="bg-muted/40 border border-border/30 px-4 py-4 rounded-2xl rounded-tl-none flex items-center gap-1.5">
                      {[0, 1, 2].map(d => (
                        <span key={d} className="w-1.5 h-1.5 bg-primary/30 rounded-full animate-bounce" style={{ animationDelay: `${d * 0.15}s` }} />
                      ))}
                    </div>
                  </div>
                )}

                {/* Suggestions nested inside scrollable area */}
                {showSuggestions && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_BUTTONS.map(btn => (
                      <button key={btn} onClick={() => handleSend(btn)}
                        className="text-[11px] px-2.5 py-1.5 rounded-md border border-border text-foreground bg-secondary hover:bg-secondary/80 hover:border-foreground/30 transition-colors font-medium">
                        {btn}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3.5 border-t border-border bg-card">
                <form onSubmit={e => { e.preventDefault(); handleSend(input); }} className="flex items-center gap-2.5">
                  <input
                    type="text"
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    placeholder="Message AI Assistant..."
                    className="flex-1 bg-background border border-border rounded-md px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  />
                  <button type="submit" disabled={!input.trim() || isTyping || isStreaming}
                    className="size-9 bg-primary text-primary-foreground rounded-md flex items-center justify-center disabled:opacity-40 hover:bg-primary/90 transition-colors shrink-0">
                    <Send size={16} />
                  </button>
                </form>
              </div>
            </div>

            {/* Resize Indicator */}
            <div 
              onPointerDown={onResizeStart}
              onPointerMove={onResizeMove}
              onPointerUp={onResizeEnd}
              onPointerLeave={onResizeEnd}
              className="absolute top-0 left-0 w-8 h-8 cursor-nwse-resize z-20 group"
            >
              <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-primary/20 group-hover:border-primary group-hover:scale-110 transition-all rounded-tl-sm" />
              <div className="absolute top-3.5 left-3.5 w-1.5 h-1.5 bg-primary/10 rounded-full group-hover:bg-primary group-hover:scale-125 transition-all" />
              <div className="bg-primary/5 absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity rounded-br-3xl" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Restrained Floating Chat Launcher (hidden while drawer is open) */}
      {!isOpen && (
        <div className="fixed bottom-6 right-6 z-[110] flex items-center justify-end pointer-events-none">
          <button
            onClick={() => setIsOpen(true)}
            aria-label="Open AI Assistant"
            className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-card text-foreground border border-border shadow-lg hover:border-foreground/30 hover:bg-secondary transition-colors text-xs font-medium"
          >
            <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
            <MessageSquare size={15} className="text-muted-foreground" />
            <span className="hidden sm:inline">Ask AI</span>
          </button>
        </div>
      )}
    </>
  );
};

export default ChatAssistant;
;
