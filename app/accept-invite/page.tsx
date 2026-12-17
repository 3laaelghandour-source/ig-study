"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";

export default function AcceptInvitePage() {
  const router=useRouter();
  const [username,setUsername]=useState("");
  const [password,setPassword]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    const token=new URLSearchParams(window.location.search).get("token")||"";
    if(!token){setError("Invitation link is missing its token.");return;}
    fetch("/api/invitations/accept?token="+encodeURIComponent(token))
      .then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Invalid invitation.");setUsername(d.invitation.username);})
      .catch(e=>setError(e instanceof Error?e.message:"Could not verify invitation."));
  },[]);

  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setBusy(true);
    try{
      const token=new URLSearchParams(window.location.search).get("token")||"";
      const r=await fetch("/api/invitations/accept",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,password})});
      const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not accept invitation.");
      router.replace("/dashboard");router.refresh();
    }catch(err){setError(err instanceof Error?err.message:"Could not accept invitation.");}finally{setBusy(false);}
  }

  return <main className="auth-page">
    <section className="auth-side">
      <div className="auth-brand"><span className="brand-mark">iG</span><span>iG Study</span></div>
      <div className="auth-message">
        <div className="eyebrow">Private workspace invitation</div>
        <h1 className="auth-headline">Join your<br/>study space.</h1>
        <p className="auth-copy">Your username has already been reserved by the workspace owner. Set a password to activate your account.</p>
      </div>
      <div className="auth-note">INVITE-ONLY MEMBERSHIP</div>
    </section>
    <section className="auth-main">
      <div className="auth-card">
        <div className="mobile-brand"><span className="brand-mark">iG</span><b>iG Study</b></div>
        <div className="stat-icon" style={{marginBottom:22}}><UserPlus size={19}/></div>
        <h2 className="auth-title">Accept invitation</h2>
        <p className="auth-desc">Your reserved username and new password will be your sign-in details.</p>
        <div className="form-field">
          <label className="field-label">Your username</label>
          <div className="field-input" style={{fontWeight:800,color:"var(--blue)"}}>{username||"Verifying invitation…"}</div>
        </div>
        <form onSubmit={submit}>
          <div className="form-field">
            <label className="field-label">Password (12+ characters)</label>
            <input className="field-input" type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} required/>
          </div>
          {error&&<div className="inline-error">{error}</div>}
          <button className="primary-btn" style={{width:"100%",padding:12}} disabled={busy||!username}>{busy?"Joining…":"Accept invitation"}</button>
        </form>
      </div>
    </section>
  </main>;
}
