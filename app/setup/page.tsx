"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

export default function SetupPage() {
  const router = useRouter();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [username,setUsername]=useState(""); const [password,setPassword]=useState(""); const [secret,setSecret]=useState("");
  const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
  useEffect(()=>{fetch("/api/setup").then(r=>r.json()).then(d=>setAvailable(Boolean(d.setupRequired))).catch(()=>setAvailable(false));},[]);
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setBusy(true);
    try{
      const r=await fetch("/api/setup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username,password,secret})});
      const d=await r.json();if(!r.ok)throw new Error(d.error||"Setup failed.");
      router.replace("/dashboard");router.refresh();
    }catch(err){setError(err instanceof Error?err.message:"Setup failed.");}finally{setBusy(false);}
  }
  return <main className="auth-page"><section className="auth-side"><div className="auth-brand"><span className="brand-mark">iG</span><span>iG Study</span></div><div className="auth-message"><div className="eyebrow">Workspace initialization</div><h1 className="auth-headline">Set up your<br/>private library.</h1><p className="auth-copy">Create the first owner username and password. This one-time setup is protected by a secret stored in your Vercel environment variables.</p></div><div className="auth-note">ONE-TIME OWNER SETUP</div></section><section className="auth-main"><div className="auth-card"><div className="mobile-brand"><span className="brand-mark">iG</span><b>iG Study</b></div><div className="stat-icon" style={{marginBottom:22}}><ShieldCheck size={19}/></div><h2 className="auth-title">Create owner account</h2><p className="auth-desc">This form only works before the first account is created.</p>
  {available===false?<div className="inline-error">Setup is already complete, or the database is not configured. Sign in instead.</div>:available===null?<p className="muted">Checking workspace…</p>:<form onSubmit={submit}><div className="form-field"><label className="field-label">Owner username</label><input className="field-input" value={username} onChange={e=>setUsername(e.target.value)} placeholder="owner_name" minLength={3} maxLength={24} pattern="[A-Za-z0-9_.-]{3,24}" autoComplete="username" required/><div className="muted" style={{fontSize:10,marginTop:5}}>3–24 characters: letters, numbers, dot, underscore, hyphen.</div></div><div className="form-field"><label className="field-label">Password (12+ characters)</label><input className="field-input" type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} required/></div><div className="form-field"><label className="field-label">One-time bootstrap secret</label><input className="field-input" type="password" value={secret} onChange={e=>setSecret(e.target.value)} required/></div>{error&&<div className="inline-error">{error}</div>}<button className="primary-btn" style={{width:"100%",padding:12}} disabled={busy}>{busy?"Creating owner…":"Create owner account"}</button></form>}
  <p style={{textAlign:"center",marginTop:20,fontSize:11}}><a href="/login" style={{color:"var(--blue)"}}>Back to sign in</a></p></div></section></main>;
}
