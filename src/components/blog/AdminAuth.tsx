import { useState, useEffect, useRef, Suspense, lazy } from "react";
import { Lock, Unlock, Loader2, ShieldCheck, Key } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

const UnifiedAdminDashboard = lazy(() =>
  import("../cms/UnifiedAdminDashboard").then(m => ({ default: m.UnifiedAdminDashboard }))
);
import { motion, AnimatePresence } from "framer-motion";

interface AdminAuthProps {
  isAdmin: boolean;
  setIsAdmin: (val: boolean) => void;
  forceOpen?: boolean;
}

export function AdminAuth({ isAdmin, setIsAdmin, forceOpen = false }: AdminAuthProps) {
  const [isOpen, setIsOpen] = useState(forceOpen);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const { login, logout, hasAccess } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (forceOpen && !isAdmin) {
      setIsOpen(true);
    }
  }, [forceOpen, isAdmin]);

  // Sync isAdmin with Context state
  useEffect(() => {
    setIsAdmin(hasAccess("admin") || hasAccess("editor"));
  }, [hasAccess, setIsAdmin]);

  // Global Ctrl + L Keyboard Shortcut to Open Lock Modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
        if (!isAdmin) {
          e.preventDefault();
          setIsOpen(true);
          setError("");
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAdmin]);

  // Auto-focus and select password input when modal opens
  useEffect(() => {
    if (isOpen && !isAdmin) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 50); // small delay to allow transition mount
      return () => clearTimeout(timer);
    }
  }, [isOpen, isAdmin]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    // Pass empty string as username so server uses password-only check. 
    // We try admin first, if it fails backend doesn't care if we just fall back, but ideally we check editor too.
    // For simplicity, we just send "editor" or "admin" based on the password if they match.
    // Since our backend checks if type === 'admin', we can just fire two requests or let the backend do it.
    // Actually, we'll try admin login. If failed, try editor.
    let successLogin = await login("admin", password, "");
    if (!successLogin) {
      successLogin = await login("editor", password, "");
    }
    
    if (successLogin) {
      setSuccess(true);
      setPassword("");
      setTimeout(() => {
        setIsOpen(false);
        setSuccess(false);
      }, 1200);
    } else {
      setError("Incorrect password. Try again.");
    }
    setLoading(false);
  };

  const handleLogout = () => {
    logout();
    setIsOpen(false);
  };

  return (
    <>
      {/* Show floating Logout pill only when authenticated as admin/editor */}
      {isAdmin && (
        <div className="fixed bottom-6 left-6 z-50">
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-destructive text-destructive-foreground text-xs font-medium shadow-sm hover:bg-destructive/90 transition-colors"
          >
            <Unlock size={13} /> Logout Admin
          </button>
        </div>
      )}

      {/* Login Popup (triggered via /admin or Ctrl+L) */}
      <AnimatePresence>
        {isOpen && !isAdmin && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed bottom-6 left-6 z-[60] w-[280px] p-4 bg-card border border-border rounded-lg shadow-xl"
          >
            <div className="flex items-center gap-2 mb-1 text-foreground font-heading font-medium text-sm">
              <Key size={14} className="text-primary" /> Site Unlock
            </div>
            <p className="text-xs text-muted-foreground mb-3">Enter password to unlock Secret Resources & Blog CMS.</p>

            {success ? (
              <div className="flex items-center justify-center gap-2 py-3 text-green-500 font-medium text-sm animate-in fade-in">
                <ShieldCheck size={16} /> Access Granted!
              </div>
            ) : (
              <form onSubmit={handleLogin} className="space-y-3">
                <input
                  ref={inputRef}
                  type="password"
                  placeholder="Enter site password..."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-muted/50 border border-border/50 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/30 transition-all"
                />

                {error && <p className="text-xs text-destructive">{error}</p>}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="flex-1 px-3 py-2 rounded-lg text-xs font-medium bg-muted text-muted-foreground hover:bg-muted/80 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!password || loading}
                    className="flex-1 px-3 py-2 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 flex justify-center items-center gap-1.5"
                  >
                    {loading ? <Loader2 size={12} className="animate-spin" /> : "Unlock"}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Unified Dashboard Overlay for Authorized Users */}
      {isAdmin && (
        <Suspense fallback={
          <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-[9999] flex items-center justify-center">
            <div className="w-8 h-8 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
          </div>
        }>
          <UnifiedAdminDashboard />
        </Suspense>
      )}
    </>
  );
}
