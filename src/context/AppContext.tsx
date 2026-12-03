import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { api, type PublicUser } from "../lib/server";
import { verifyJWT } from "../lib/auth";

type ToastKind = "success" | "error" | "info";
interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  body?: string;
}

interface Ctx {
  user: PublicUser | null;
  token: string | null;
  login: (token: string, user: PublicUser) => void;
  logout: () => void;
  toast: (kind: ToastKind, title: string, body?: string) => void;
}

const AppCtx = createContext<Ctx | null>(null);
const SESSION_KEY = "skybook.session";

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<{ token: string; user: PublicUser } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (raw) {
          const s = JSON.parse(raw) as { token: string };
          if (verifyJWT(s.token)) {
            const user = await api.me(s.token);
            setSession({ token: s.token, user });
          } else localStorage.removeItem(SESSION_KEY);
        }
      } catch {
        localStorage.removeItem(SESSION_KEY);
      }
      setReady(true);
    })();
  }, []);

  const login = useCallback((token: string, user: PublicUser) => {
    setSession({ token, user });
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({ token }));
    } catch {
      /* ignore */
    }
  }, []);

  const logout = useCallback(() => {
    setSession(null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const toast = useCallback((kind: ToastKind, title: string, body?: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, title, body }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5200);
  }, []);

  const value = useMemo<Ctx>(
    () => ({ user: session?.user ?? null, token: session?.token ?? null, login, logout, toast }),
    [session, login, logout, toast]
  );

  if (!ready) return null;

  return (
    <AppCtx.Provider value={value}>
      {children}
      <div className="fixed right-4 top-20 z-[100] flex w-[min(92vw,380px)] flex-col gap-3">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 60, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 60, scale: 0.95 }}
              className="flex gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-2xl shadow-ink-900/15"
            >
              <div
                className={
                  "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full " +
                  (t.kind === "success" ? "bg-jade-100 text-jade-700" : t.kind === "error" ? "bg-rose-100 text-rose-600" : "bg-ink-100 text-ink-700")
                }
              >
                {t.kind === "success" ? <CheckCircle2 size={18} /> : t.kind === "error" ? <AlertTriangle size={18} /> : <Info size={18} />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-ink-900">{t.title}</div>
                {t.body && <div className="mt-0.5 text-sm text-ink-500">{t.body}</div>}
              </div>
              <button onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="text-ink-300 hover:text-ink-700">
                <X size={16} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </AppCtx.Provider>
  );
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside provider");
  return c;
}
