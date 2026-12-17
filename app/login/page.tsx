"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, UserRound, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import LanguageSwitch from "@/components/language-switch";

export default function LoginPage() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);

  useEffect(() => {
    fetch("/api/setup")
      .then(r => r.json())
      .then(d => setSetupRequired(Boolean(d.setupRequired)))
      .catch(() => setSetupRequired(false));
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("Could not sign in.","تعذر تسجيل الدخول."));
      router.replace("/dashboard"); router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Could not sign in.","تعذر تسجيل الدخول."));
    } finally { setBusy(false); }
  }

  return <main className="auth-page">
    <section className="auth-side">
      <div className="auth-brand"><span className="brand-mark">iG</span><span>iG Study</span></div>
      <div className="auth-message">
        <div className="eyebrow">{t("Your private academic space","مساحتك الأكاديمية الخاصة")}</div>
        <h1 className="auth-headline">{t("Everything you study.","كل ما تدرسه.")}<br/>{t("One clear place.","في مكان واحد منظم.")}</h1>
        <p className="auth-copy">{t("Keep lectures, practical material, voice recordings, images, and personal notes organized in a private workspace shared only with the people you choose.","نظّم المحاضرات والمواد العملية والتسجيلات الصوتية والصور والملاحظات في مساحة خاصة لا يدخلها إلا الأشخاص الذين تختارهم.")}</p>
      </div>
      <div className="auth-note">{t("PRIVATE BY DESIGN · BUILT FOR YOUR STUDY FLOW","خصوصية من البداية · مصممة لتنظيم دراستك")}</div>
    </section>
    <section className="auth-main">
      <div className="auth-locale"><LanguageSwitch/></div>
      <div className="auth-card">
        <div className="mobile-brand"><span className="brand-mark">iG</span><b>iG Study</b></div>
        <div className="stat-icon" style={{marginBottom:22}}><LockKeyhole size={19}/></div>
        <h2 className="auth-title">{t("Welcome back","مرحبًا بعودتك")}</h2>
        <p className="auth-desc">{t("Sign in using your username and password.","سجّل الدخول باستخدام اسم المستخدم وكلمة المرور.")}</p>
        <form onSubmit={submit}>
          <div className="form-field">
            <label className="field-label">{t("Username","اسم المستخدم")}</label>
            <div style={{position:"relative"}}>
              <UserRound size={15} style={{position:"absolute",left:11,top:12,color:"var(--muted)"}}/>
              <input className="field-input" style={{paddingLeft:34}} type="text" autoComplete="username" placeholder={t("your_username","اسم_المستخدم")} value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={24} required/>
            </div>
          </div>
          <div className="form-field">
            <label className="field-label">{t("Password","كلمة المرور")}</label>
            <input className="field-input" type="password" autoComplete="current-password" placeholder={t("Enter your password","اكتب كلمة المرور")} value={password} onChange={e=>setPassword(e.target.value)} required/>
          </div>
          {error && <div className="inline-error">{language==="ar" ? "تعذر تسجيل الدخول. " + error : error}</div>}
          <button className="primary-btn" style={{width:"100%",marginTop:8,padding:12}} disabled={busy}>{busy ? t("Signing in…","جارٍ تسجيل الدخول…") : t("Sign in","تسجيل الدخول")} <LockKeyhole size={15}/></button>
        </form>
        {setupRequired && <div className="owner-setup-prompt">
          <div className="owner-setup-icon"><ShieldCheck size={17}/></div>
          <div className="owner-setup-copy">
            <b>{t("First time here?","أول مرة تستخدم الموقع؟")}</b>
            <span>{t("Create the owner account to initialize this workspace.","أنشئ حساب المالك لتفعيل مساحة العمل.")}</span>
            <a href="/setup">{t("Set up owner account","تسجيل حساب المالك")}</a>
          </div>
        </div>}
        <p className="muted" style={{fontSize:10,textAlign:"center",marginTop:22}}>{t("Only invited members can access iG Study.","الدخول إلى iG Study متاح للأعضاء المدعوين فقط.")}</p>
      </div>
    </section>
  </main>;
}
