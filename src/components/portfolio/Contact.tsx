import { portfolioData as initialData } from "@/data/portfolioData";
import { useCMSData } from "@/context/CMSContext";
import { logger } from "@/lib/logger";
import { Mail, Phone, Linkedin, Github, Send, Loader2, CheckCircle, Copy, Check, ArrowUpRight, ChevronDown, MessageSquare } from "lucide-react";
import { useState, FormEvent, useRef, useMemo } from "react";

const Contact = () => {
  const personal = useCMSData(d => d.personal) || initialData.personal;
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [errorDetail, setErrorDetail] = useState("");
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [showFormMobile, setShowFormMobile] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatus("sending");
    setErrorDetail("");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          message: form.message,
        }),
      });

      if (response.ok) {
        setStatus("sent");
        setForm({ name: "", email: "", message: "" });
        logger.addLog({
          action: "CONTACT_SEND",
          status: "success",
          message: "Contact form message delivered via /api/contact.",
        });
      } else {
        let serverMessage = `HTTP ${response.status}`;
        try {
          const data = await response.json();
          if (data?.message) serverMessage = String(data.message);
        } catch {
          // ignore non-JSON error body
        }
        console.error(`[Contact] /api/contact failed (${response.status}):`, serverMessage);
        logger.addLog({
          action: "CONTACT_SEND",
          status: "error",
          message: `Contact send failed (${response.status}): ${serverMessage}`,
          metadata: { httpStatus: response.status, detail: serverMessage },
        });
        setErrorDetail(serverMessage);
        setStatus("error");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[Contact] Network error sending message:", err);
      logger.addLog({
        action: "CONTACT_SEND",
        status: "error",
        message: `Contact send network error: ${msg}`,
      });
      setErrorDetail(msg);
      setStatus("error");
    } finally {
      setTimeout(() => setStatus("idle"), 4500);
    }
  };

  const p = personal || initialData.personal;

  const handleCopyEmail = async () => {
    if (!p.email) return;
    try {
      await navigator.clipboard.writeText(p.email);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Clipboard API fallback ignored if denied
    }
  };

  const socialLinks = useMemo(() => {
    return [
      p.phone && { icon: Phone, label: p.phone, href: `tel:${p.phone}`, external: false },
      p.linkedin && { icon: Linkedin, label: "LinkedIn", href: p.linkedin, external: true },
      p.github && { icon: Github, label: "GitHub", href: p.github, external: true },
    ].filter(Boolean) as { icon: typeof Mail; label: string; href: string; external: boolean }[];
  }, [p]);

  return (
    <section id="contact" className="section-padding">
      <div className="container mx-auto max-w-6xl">
        <div className="grid lg:grid-cols-[1fr,1.15fr] gap-6 md:gap-12 lg:gap-16 items-start">
          {/* Left: Clean Inline Contact Links + Email Copy */}
          <div>
            <h2 className="text-2xl md:text-3xl font-heading font-bold text-foreground mb-3">
              Get in Touch
            </h2>
            <p className="text-muted-foreground text-sm md:text-base max-w-[46ch] mb-5 md:mb-8 leading-relaxed">
              Open to AI Engineering roles, freelance ML/RAG system builds, and technical collaborations.
            </p>

            <div className="border-t border-border">
              {p.email && (
                <div className="py-3.5 border-b border-border flex items-center justify-between gap-3">
                  <a
                    href={`mailto:${p.email}`}
                    className="inline-flex items-center gap-3 text-sm text-foreground hover:text-primary transition-colors min-w-0"
                  >
                    <Mail size={15} className="text-muted-foreground shrink-0" />
                    <span className="truncate font-mono text-xs sm:text-sm">{p.email}</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-border bg-card text-xs font-mono text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors shrink-0"
                    aria-label="Copy email address"
                  >
                    {copiedEmail ? (
                      <>
                        <Check size={12} className="text-primary" />
                        <span className="text-primary">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {socialLinks.map(({ icon: Icon, label, href, external }) => (
                <a
                  key={label}
                  href={href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noopener noreferrer" : undefined}
                  className="py-3.5 border-b border-border flex items-center justify-between gap-3 text-sm text-foreground hover:text-primary transition-colors group"
                >
                  <span className="inline-flex items-center gap-3">
                    <Icon size={15} className="text-muted-foreground group-hover:text-primary transition-colors" />
                    <span>{label}</span>
                  </span>
                  <ArrowUpRight size={14} className="text-muted-foreground group-hover:text-primary transition-colors" />
                </a>
              ))}
            </div>
          </div>

          {/* Right: Clean Form (collapsible on < md) */}
          <div>
            <button
              type="button"
              onClick={() => setShowFormMobile((prev) => !prev)}
              aria-expanded={showFormMobile}
              className="md:hidden w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg border border-border bg-card text-sm font-medium text-foreground hover:bg-secondary/60 transition-colors mb-3"
            >
              <span className="inline-flex items-center gap-2">
                <MessageSquare size={15} className="text-primary" />
                Send a direct message
              </span>
              <ChevronDown
                size={15}
                className={`text-muted-foreground transition-transform duration-150 ${showFormMobile ? "rotate-180" : ""}`}
              />
            </button>

            <form
              ref={formRef}
              onSubmit={handleSubmit}
              className={`editorial-surface p-5 md:p-8 space-y-4 ${showFormMobile ? "block" : "hidden md:block"}`}
            >
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-name" className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">
                  Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full bg-background border border-border rounded-md px-3.5 py-2.5 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-colors"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">
                  Email
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full bg-background border border-border rounded-md px-3.5 py-2.5 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-colors"
                />
              </div>
            </div>

            <div>
              <label htmlFor="contact-message" className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">
                Message
              </label>
              <textarea
                id="contact-message"
                required
                rows={4}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="w-full bg-background border border-border rounded-md px-3.5 py-2.5 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-colors resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={status === "sending"}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors disabled:opacity-60"
            >
              {status === "sending" && (
                <>
                  <Loader2 size={15} className="animate-spin" /> Sending...
                </>
              )}
              {status === "sent" && (
                <>
                  <CheckCircle size={15} /> Message Sent
                </>
              )}
              {status === "error" && <>Failed to send. Please email directly.</>}
              {status === "idle" && (
                <>
                  Send Message <Send size={14} />
                </>
              )}
            </button>
            {errorDetail && (
              <p role="alert" className="text-xs font-mono text-destructive text-center break-words">
                {errorDetail}
              </p>
            )}
            </form>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Contact;
