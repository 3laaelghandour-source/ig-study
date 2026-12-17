"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, KeyRound } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import LanguageSwitch from "@/components/language-switch";

export default function SetupPage() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [availabilityError, setAvailabilityError] = useState("");
  const [username,setUsername]=useState("iGhandour");
  const [password,setPassword]=useState("");
  const [secret,setSecret]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);

  useEffect(() => {
    let active = true;
    async function checkSetup() {
      try {
        const response = await fetch("/api/setup");
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Database is not ready.");
        }
        if (active) setAvailable(Boolean(data.setupRequired));
      } catch (cause) {
        if (!active) return;
        setAvailable(false);
        setAvailabilityError(
          cause instanceof Error ? cause.message : "Unable to reach the setup service."
        );
      }
    }
    void checkSetup();
    return () => { active = false; };
  }, []);

  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setBusy(true);
    try{
      const r=await fetch("/api/setup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username,password,secret})});
      const d=await r.json();
      if(!r.ok)throw new Error(d.error||t("Setup failed.","فشل إعداد الحساب."));
      router.replace("/dashboard");router.refresh();
    }catch(err){
      setError(err instanceof Error?err.message:t("Setup failed.","فشل إعداد الحساب."));
    }finally{setBusy(false);}
  }

  return <main className="auth-page">
    <section className="auth-side">
      <div className="auth-brand"><span className="brand-mark">iG</span><span>iG Study</span></div>
      <div className="auth-message">
        <div className="eyebrow">{t("Owner registration","تسجيل حساب المالك")}</div>
        <h1 className="auth-headline">{t("Start your private","ابدأ مساحتك") }<br/>{t("study workspace.","الدراسية الخاصة.")}</h1>
        <p className="auth-copy">{t("The first account becomes the workspace owner and receives full control over members, permissions, and study content.","أول حساب يتم إنشاؤه يصبح مالك مساحة العمل، ويحصل على التحكم الكامل في الأعضاء والصلاحيات والمحتوى الدراسي.")}</p>
      </div>
      <div className="auth-note">{t("ONE-TIME OWNER REGISTRATION","تسجيل المالك لمرة واحدة فقط")}</div>
    </section>
    <section className="auth-main">
      <div className="auth-locale"><LanguageSwitch/></div>
      <div className="auth-card">
        <div className="mobile-brand"><span className="brand-mark">iG</span><b>iG Study</b></div>
        <div className="stat-icon" style={{marginBottom:22}}><ShieldCheck size={19}/></div>
        <h2 className="auth-title">{t("Create owner account","إنشاء حساب المالك")}</h2>
        <p className="auth-desc">{t("Choose the username and password you will use every time you sign in.","اختر اسم المستخدم وكلمة المرور اللذين ستستخدمهما عند كل تسجيل دخول.")}</p>
        {availabilityError
          ? <div className="inline-error">{t("Could not check the database connection: ","تعذر التحقق من اتصال قاعدة البيانات: ")}{availabilityError}</div>
          : available===false
            ? <div className="inline-error">{t("Owner registration is already complete. Sign in instead.","تم إنشاء حساب المالك بالفعل. يمكنك تسجيل الدخول.")}</div>
          : available===null
            ? <p className="muted">{t("Checking workspace…","جارٍ التحقق من مساحة العمل…")}</p>
            : <form onSubmit={submit}>
              <div className="form-field">
                <label className="field-label">{t("Owner username","اسم مستخدم المالك")}</label>
                <input className="field-input" value={username} onChange={e=>setUsername(e.target.value)} placeholder={t("owner_name","owner_name")} minLength={3} maxLength={24} pattern="[A-Za-z0-9_.-]{3,24}" autoComplete="username" required/>
                <div className="muted" style={{fontSize:10,marginTop:5}}>{t("3–24 characters: letters, numbers, dot, underscore, hyphen.","من 3 إلى 24 حرفًا: حروف أو أرقام أو نقطة أو شرطة سفلية أو شرطة.")}</div>
              </div>
              <div className="form-field">
                <label className="field-label">{t("Password (12+ characters)","كلمة المرور (12 حرفًا على الأقل)")}</label>
                <input className="field-input" type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} required/>
              </div>
              <div className="bootstrap-help">
                <div className="bootstrap-help-icon"><KeyRound size={15}/></div>
                <p>{t("The one-time setup key is BOOTSTRAP_SECRET. Add it in Vercel → Project Settings → Environment Variables before opening this page.","مفتاح التأسيس لمرة واحدة اسمه BOOTSTRAP_SECRET. أضِفه في Vercel ← إعدادات المشروع ← متغيرات البيئة قبل فتح هذه الصفحة.")}</p>
              </div>
              <div className="form-field">
                <label className="field-label">{t("One-time setup key","مفتاح التأسيس لمرة واحدة")}</label>
                <input className="field-input" type="password" autoComplete="off" value={secret} onChange={e=>setSecret(e.target.value)} required/>
              </div>
              {error&&<div className="inline-error">{language==="ar"?"تعذر إنشاء حساب المالك: "+error:error}</div>}
              <button className="primary-btn" style={{width:"100%",padding:12}} disabled={busy}>{busy?t("Creating owner…","جارٍ إنشاء حساب المالك…"):t("Create owner account","إنشاء حساب المالك")}</button>
            </form>
        }
        <p style={{textAlign:"center",marginTop:20,fontSize:11}}><a href="/login" style={{color:"var(--blue)"}}>{t("Back to sign in","العودة لتسجيل الدخول")}</a></p>
      </div>
    </section>
  </main>;
}
