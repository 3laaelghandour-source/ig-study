"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, LockKeyhole, Mail, MoonStar } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not sign in.");
      router.replace("/dashboard"); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not sign in."); }
    finally { setBusy(false); }
  }

  return <main className="auth-page">
    <section className="auth-side">
      <div className="auth-brand"><span className="brand-mark">iG</span><span>iG Study</span></div>
      <div className="auth-message">
        <div className="eyebrow">Your private academic space</div>
        <h1 className="auth-headline">Everything you study.<br/>One clear place.</h1>
        <p className="auth-copy">Keep lectures, practical material, voice recordings, images, and personal notes organized in a private workspace shared only with the people you choose.</p>
      </div>
      <div className="auth-note">PRIVATE BY DESIGN · BUILT FOR YOUR STUDY FLOW</div>
    </section>
    <section className="auth-main">
      <div className="auth-card">
        <div className="mobile-brand"><span className="brand-mark">iG</span><b>iG Study</b></div>
        <div className="stat-icon" style={{marginBottom:22}}><LockKeyhole size={19}/></div>
        <h2 className="auth-title">Welcome back</h2>
        <p className="auth-desc">Sign in to your private study workspace. Access is invitation-only.</p>
        <form onSubmit={submit}>
          <div className="form-field"><label className="field-label">Email address</label><input className="field-input" type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)} required/></div>
          <div className="form-field"><label className="field-label">Password</label><input className="field-input" type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)} required/></div>
          {error && <div className="inline-error">{error}</div>}
          <button className="primary-btn" style={{width:"100%",marginTop:8,padding:12}} disabled={busy}>{busy ? "Signing in…" : "Sign in"} <LockKeyhole size={15}/></button>
        </form>
        <p className="muted" style={{fontSize:10,textAlign:"center",marginTop:22}}>Only invited members can access iG Study.</p>
      </div>
    </section>
  </main>;
}
