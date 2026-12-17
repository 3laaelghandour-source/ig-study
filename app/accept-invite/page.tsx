"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import LanguageSwitch from "@/components/language-switch";

export default function AcceptInvitePage() {
  const router=useRouter();
  const { language, t } = useLanguage();
  const [username,setUsername]=useState("");
  const [password,setPassword]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    const token=new URLSearchParams(window.location.search).get("token")||"";
    if(!token){setError(t("Invitation link is missing its token.","رابط الدعوة غير مكتمل."));return;}
    fetch("/api/invitations/accept?token="+encodeURIComponent(token))
      .then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||t("Invalid invitation.","الدعوة غير صالحة."));setUsername(d.invitation.username);})
      .catch(e=>setError(e instanceof Error?e.message:t("Could not verify invitation.","تعذر التحقق من الدعوة.")));
  },[t]);

  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setBusy(true);
    try{
      const token=new URLSearchParams(window.location.search).get("token")||"";
      const r=await fetch("/api/invitations/accept",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,password})});
      const d=await r.json();if(!r.ok)throw new Error(d.error||t("Could not accept invitation.","تعذر قبول الدعوة."));
      router.replace("/dashboard");router.refresh();
    }catch(err){setError(err instanceof Error?err.message:t("Could not accept invitation.","تعذر قبول الدعوة."));}
    finally{setBusy(false);}
  }

  return <main className="auth-page">
    <section className="auth-side">
      <div className="auth-brand"><span className="brand-mark">iG</span><span>iG Study</span></div>
      <div className="auth-message">
        <div className="eyebrow">{t("Private workspace invitation","دعوة لمساحة عمل خاصة")}</div>
        <h1 className="auth-headline">{t("Join your","انضم إلى") }<br/>{t("study space.","مساحتك الدراسية.")}</h1>
        <p className="auth-copy">{t("Your username has already been reserved by the workspace owner. Set a password to activate your account.","مالك مساحة العمل حجز لك اسم المستخدم بالفعل. اختر كلمة مرور لتفعيل حسابك.")}</p>
      </div>
      <div className="auth-note">{t("INVITE-ONLY MEMBERSHIP","العضوية بالدعوات فقط")}</div>
    </section>
    <section className="auth-main">
      <div className="auth-locale"><LanguageSwitch/></div>
      <div className="auth-card">
        <div className="mobile-brand"><span className="brand-mark">iG</span><b>iG Study</b></div>
        <div className="stat-icon" style={{marginBottom:22}}><UserPlus size={19}/></div>
        <h2 className="auth-title">{t("Accept invitation","قبول الدعوة")}</h2>
        <p className="auth-desc">{t("Your reserved username and new password will be your sign-in details.","اسم المستخدم المحجوز وكلمة المرور الجديدة هما بيانات تسجيل الدخول الخاصة بك.")}</p>
        <div className="form-field">
          <label className="field-label">{t("Your username","اسم المستخدم")}</label>
          <div className="field-input" style={{fontWeight:800,color:"var(--blue)"}}>{username||t("Verifying invitation…","جارٍ التحقق من الدعوة…")}</div>
        </div>
        <form onSubmit={submit}>
          <div className="form-field">
            <label className="field-label">{t("Password (12+ characters)","كلمة المرور (12 حرفًا على الأقل)")}</label>
            <input className="field-input" type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} required/>
          </div>
          {error&&<div className="inline-error">{language==="ar"?"تعذر قبول الدعوة: "+error:error}</div>}
          <button className="primary-btn" style={{width:"100%",padding:12}} disabled={busy||!username}>{busy?t("Joining…","جارٍ الانضمام…"):t("Accept invitation","قبول الدعوة")}</button>
        </form>
      </div>
    </section>
  </main>;
}
