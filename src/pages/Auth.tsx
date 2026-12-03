import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, EyeOff, LogIn, Mail, ShieldCheck, Sparkles, User, UserPlus, Lock } from "lucide-react";
import { Button, Field, Logo, inputCls } from "../components/ui";
import { useApp } from "../context/AppContext";
import { api, errMsg } from "../lib/server";
import { cn } from "../utils/cn";

function strength(p: string) {
  let s = 0;
  if (p.length >= 6) s++;
  if (p.length >= 10) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return s;
}

export default function Auth() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { user, login, toast } = useApp();
  const [mode, setMode] = useState<"login" | "register">(sp.get("mode") === "register" ? "register" : "login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const next = sp.get("next");

  useEffect(() => {
    if (user) nav(next || (user.role === "ADMIN" ? "/admin" : "/"), { replace: true });
  }, [user, next, nav]);

  const done = (token: string, u: Parameters<typeof login>[1]) => {
    login(token, u);
    toast("success", `Welcome${u.role === "ADMIN" ? ", airline admin" : ""} ${u.name.split(" ")[0]}!`, u.role === "ADMIN" ? "Role-based admin access granted." : "You’re signed in.");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy("form");
    try {
      const r = mode === "login" ? await api.login({ email: form.email, password: form.password }) : await api.register(form);
      done(r.token, r.user);
    } catch (ex) {
      setErr(errMsg(ex));
    }
    setBusy(null);
  };

  const demo = async (role: "passenger" | "admin") => {
    setErr("");
    setBusy(role);
    try {
      const r = await api.login({ email: `${role}@skybook.demo`, password: role === "admin" ? "admin123" : "pass1234" });
      done(r.token, r.user);
    } catch (ex) {
      setErr(errMsg(ex));
    }
    setBusy(null);
  };

  const st = strength(form.password);

  return (
    <div className="grid min-h-[calc(100vh-100px)] lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-ink-950 via-ink-900 to-jade-900 p-14 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="grid-bg absolute inset-0 opacity-40" />
        <div className="absolute -right-24 top-1/3 h-96 w-96 animate-spin-slow rounded-full border border-dashed border-jade-300/30" />
        <div className="absolute -right-10 top-1/3 mt-14 h-72 w-72 animate-spin-slow rounded-full border border-dashed border-gold-300/30" style={{ animationDirection: "reverse" }} />
        <div className="relative"><Logo light size={42} /></div>
        <div className="relative">
          <motion.div animate={{ y: [0, -12, 0] }} transition={{ repeat: Infinity, duration: 5 }} className="mb-8 inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-white/10 backdrop-blur">
            <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="#f0cf6a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 13.2 21 4l-4.8 16.2-4.6-6.1-4.1 3.4.2-5.1z" fill="rgba(240,207,106,.2)" /><path d="M11.6 14.1 21 4" /></svg>
          </motion.div>
          <h2 className="font-display text-4xl font-extrabold leading-tight">Your seat.<br />Your fare.<br /><span className="text-gradient">Verified, every time.</span></h2>
          <p className="mt-5 max-w-md text-ink-200">Sign in as a passenger to search, book and check in — or as an airline admin to manage flights, fares and bookings with role-based access.</p>
        </div>
        <div className="relative grid grid-cols-2 gap-3 text-sm">
          {["JWT-secured sessions", "bcrypt-hashed passwords", "Role-based admin APIs", "Sandbox payments only"].map((t) => (
            <div key={t} className="flex items-center gap-2 rounded-xl bg-white/5 px-4 py-3 text-ink-200 backdrop-blur"><ShieldCheck size={16} className="text-jade-300" />{t}</div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-center bg-ink-50 px-4 py-12 sm:px-8">
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="mb-8 grid grid-cols-2 rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-ink-100">
            {(["login", "register"] as const).map((m) => (
              <button key={m} onClick={() => { setMode(m); setErr(""); }} className={cn("relative rounded-xl py-3 text-sm font-bold transition", mode === m ? "text-white" : "text-ink-500 hover:text-ink-900")}>
                {mode === m && <motion.span layoutId="auth-tab" className="absolute inset-0 rounded-xl bg-ink-900" transition={{ type: "spring", damping: 28, stiffness: 340 }} />}
                <span className="relative z-10 flex items-center justify-center gap-2">{m === "login" ? <LogIn size={16} /> : <UserPlus size={16} />}{m === "login" ? "Sign in" : "Create account"}</span>
              </button>
            ))}
          </div>

          <h1 className="font-display text-3xl font-extrabold text-ink-900">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-1 text-sm text-ink-500">{mode === "login" ? "Sign in to book flights and manage your trips." : "New accounts are passenger accounts. Takes ten seconds."}</p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <AnimatePresence initial={false}>
              {mode === "register" && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <Field label="Full name">
                    <div className="relative"><User size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-300" /><input className={cn(inputCls, "pl-11")} placeholder="Aarav Sharma" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                  </Field>
                </motion.div>
              )}
            </AnimatePresence>
            <Field label="Email">
              <div className="relative"><Mail size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-300" /><input className={cn(inputCls, "pl-11")} type="email" placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            </Field>
            <Field label="Password">
              <div className="relative">
                <Lock size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-300" />
                <input className={cn(inputCls, "pl-11 pr-12")} type={show ? "text" : "password"} placeholder="••••••••" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-800">{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
              </div>
            </Field>
            {mode === "register" && form.password && (
              <div className="flex items-center gap-2">
                <div className="flex flex-1 gap-1">{[0, 1, 2, 3].map((i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full transition", i < st ? (st <= 1 ? "bg-rose-400" : st <= 2 ? "bg-gold-400" : "bg-jade-500") : "bg-ink-100")} />)}</div>
                <span className="w-14 text-right text-xs font-semibold text-ink-500">{["Weak", "Weak", "Fair", "Good", "Strong"][st]}</span>
              </div>
            )}
            <AnimatePresence>{err && <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{err}</motion.div>}</AnimatePresence>
            <Button type="submit" size="lg" className="w-full" loading={busy === "form"}>{mode === "login" ? "Sign in" : "Create account"}</Button>
          </form>

          <div className="my-7 flex items-center gap-4 text-xs font-bold uppercase tracking-wider text-ink-300"><span className="h-px flex-1 bg-ink-200" />Demo access<span className="h-px flex-1 bg-ink-200" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <button onClick={() => demo("passenger")} disabled={!!busy} className="group rounded-2xl border border-ink-200 bg-white p-4 text-left transition hover:border-jade-400 hover:shadow-lg disabled:opacity-60">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-jade-50 text-jade-700"><User size={18} /></div>
              <div className="text-sm font-bold">{busy === "passenger" ? "Signing in…" : "Demo passenger"}</div>
              <div className="font-mono text-[11px] text-ink-400">passenger@skybook.demo</div>
              <div className="font-mono text-[11px] text-ink-400">pass1234</div>
            </button>
            <button onClick={() => demo("admin")} disabled={!!busy} className="group rounded-2xl border border-ink-200 bg-white p-4 text-left transition hover:border-gold-400 hover:shadow-lg disabled:opacity-60">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-gold-100 text-gold-600"><Sparkles size={18} /></div>
              <div className="text-sm font-bold">{busy === "admin" ? "Signing in…" : "Airline admin"}</div>
              <div className="font-mono text-[11px] text-ink-400">admin@skybook.demo</div>
              <div className="font-mono text-[11px] text-ink-400">admin123</div>
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
