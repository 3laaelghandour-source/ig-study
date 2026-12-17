"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { upload } from "@vercel/blob/client";
import { useLanguage } from "@/components/language-provider";
import LibraryWorkspace from "@/components/library-workspace";
import {
  Activity, AudioLines, BookOpen, ChevronRight, Clock3, File, FileImage, FileText,
  Folder, FolderOpen, HardDrive, Image as ImageIcon, LayoutDashboard, Library,
  LogOut, Menu, Moon, Music2, Plus, Search, Settings, Shield, Sun, StickyNote,
  Star, Trash2, UploadCloud, Users, Video, X, ArrowUpRight, RotateCcw, LockKeyhole
} from "lucide-react";

type User = { id:string; username:string; name:string; role:"owner"|"editor"|"viewer"; can_upload:boolean };
type Level = { id:string; name:string; sort_order:number; term_count?:number };
type Term = { id:string; level_id:string; level_name:string; name:string; sort_order:number; subject_count?:number };
type Subject = { id:string; name:string; description:string; color:string; file_count:number; term_id:string|null; term_name?:string|null; level_id?:string|null; level_name?:string|null };
type FileItem = { id:string; subject_id:string; subject_name:string; file_name:string; pathname:string; content_type:string; size_bytes:string|number; created_at:string; term_id?:string|null; term_name?:string|null; level_id?:string|null; level_name?:string|null; folder_id?:string|null; folder_name?:string|null; folder_path?:string|null; academic_type?:string; sha256?:string|null; duplicate_count?:number; is_favorite?:boolean; description?:string; tags?:string[] };
type Note = { id:string; subject_id:string; title:string; body:string; is_pinned:boolean; updated_at:string };
type Member = { id:string; name:string; username:string; role:string; can_upload:boolean; is_active:boolean };
type Invite = { id:string; username:string; name:string; role:string; can_upload:boolean; expires_at:string; accepted_at:string|null };
type ActivityItem = { action:string; details:Record<string,string>; created_at:string; user_name:string|null };

const nav = [
  {id:"overview",label:"Overview",icon:LayoutDashboard,group:"Workspace"},
  {id:"library",label:"My Library",icon:Library,group:"Workspace"},
  {id:"notes",label:"Notes",icon:StickyNote,group:"Content"},
  {id:"recent",label:"Recently opened",icon:Clock3,group:"Content"},
  {id:"favorites",label:"Favorites",icon:Star,group:"Content"},
  {id:"members",label:"Members",icon:Users,group:"Manage"},
  {id:"trash",label:"Trash",icon:Trash2,group:"Manage"},
  {id:"settings",label:"Settings",icon:Settings,group:"Manage"}
];
function bytes(v:number|string){const n=Number(v||0);if(!n)return "0 B";const u=["B","KB","MB","GB","TB"];const i=Math.min(4,Math.floor(Math.log(n)/Math.log(1024)));return (n/Math.pow(1024,i)).toFixed(i?1:0)+" "+u[i];}
function ago(v:string,language:"en"|"ar"="en"){const m=Math.max(0,Math.floor((Date.now()-new Date(v).getTime())/60000));if(m<1)return language==="ar"?"الآن":"Just now";if(m<60)return language==="ar"?"منذ "+m+" د":m+"m ago";if(m<1440)return language==="ar"?"منذ "+Math.floor(m/60)+" س":Math.floor(m/60)+"h ago";if(m<43200)return language==="ar"?"منذ "+Math.floor(m/1440)+" يوم":Math.floor(m/1440)+"d ago";return new Date(v).toLocaleDateString(language==="ar"?"ar-EG":"en-US");}
function activityLabel(action:string,language:"en"|"ar"){
  if(language==="en") return action.replaceAll("_"," ");
  const labels:Record<string,string>={owner_created:"أنشأ حساب المالك",login:"سجّل الدخول",logout:"سجّل الخروج",subject_created:"أنشأ مادة",folder_created:"أنشأ مجلدًا",note_created:"أنشأ ملاحظة",note_updated:"عدّل ملاحظة",file_uploaded:"رفع ملفًا",file_trashed:"نقل ملفًا إلى سلة المحذوفات",file_restored:"استعاد ملفًا",invitation_created:"أنشأ دعوة",invitation_accepted:"قبل دعوة",member_activated:"فعّل حساب عضو",member_suspended:"أوقف حساب عضو",subject_permissions_updated:"عدّل صلاحيات مادة"};
  return labels[action] || action.replaceAll("_"," ");
}
function FileIcon({type}:{type:string}){if(type.startsWith("image/"))return <FileImage size={17}/>;if(type.startsWith("audio/"))return <Music2 size={17}/>;if(type.startsWith("video/"))return <Video size={17}/>;if(type.includes("pdf")||type.includes("word")||type.includes("powerpoint"))return <FileText size={17}/>;return <File size={17}/>;}

export default function AppShell({initialUser}:{initialUser:User}) {
  const [user]=useState(initialUser);
  const [section,setSection]=useState("overview");
  const [subjects,setSubjects]=useState<Subject[]>([]);
  const [levels,setLevels]=useState<Level[]>([]);
  const [terms,setTerms]=useState<Term[]>([]);
  const [files,setFiles]=useState<FileItem[]>([]);
  const [recentFiles,setRecentFiles]=useState<FileItem[]>([]);
  const [notes,setNotes]=useState<Note[]>([]);
  const [stats,setStats]=useState({subjects:0,files:0,notes:0,bytes:0});
  const [activity,setActivity]=useState<ActivityItem[]>([]);
  const [members,setMembers]=useState<Member[]>([]);
  const [invites,setInvites]=useState<Invite[]>([]);
  const [trash,setTrash]=useState<FileItem[]>([]);
  const [selectedSubject,setSelectedSubject]=useState("");
  const [selectedLevel,setSelectedLevel]=useState("");
  const [selectedTerm,setSelectedTerm]=useState("");
  const [fileKind,setFileKind]=useState("all");
  const [academicKind,setAcademicKind]=useState("all");
  const [search,setSearch]=useState("");
  const [theme,setTheme]=useState<"dark"|"light">("dark");
  const [mobileOpen,setMobileOpen]=useState(false);
  const [modal,setModal]=useState<"subject"|"note"|"upload"|"invite"|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [isLoading,setIsLoading]=useState(true);
  const [subjectName,setSubjectName]=useState("");
  const [subjectDescription,setSubjectDescription]=useState("");
  const [subjectTermId,setSubjectTermId]=useState("");
  const [noteTitle,setNoteTitle]=useState("");
  const [noteBody,setNoteBody]=useState("");
  const [inviteUsername,setInviteUsername]=useState("");
  const [inviteRole,setInviteRole]=useState("viewer");
  const [inviteUpload,setInviteUpload]=useState(false);
  const [inviteUrl,setInviteUrl]=useState("");
  const [uploadSubject,setUploadSubject]=useState("");
  const [uploadLevel,setUploadLevel]=useState("");
  const [uploadTerm,setUploadTerm]=useState("");
  const [uploadFolderId,setUploadFolderId]=useState<string|null>(null);
  const [uploadFolderLabel,setUploadFolderLabel]=useState("");
  const [uploadAcademicType,setUploadAcademicType]=useState("other");
  const [uploadReplaceFileId,setUploadReplaceFileId]=useState<string|null>(null);
  const [uploadFiles,setUploadFiles]=useState<FileList|null>(null);
  const [uploadQueue,setUploadQueue]=useState<{name:string;status:"queued"|"uploading"|"done"|"error"}[]>([]);
  const [uploadDragActive,setUploadDragActive]=useState(false);
  const [uploadStatus,setUploadStatus]=useState("");
  const { language, setLanguage, t } = useLanguage();

  // Use a versioned preference key so an old saved light-mode choice cannot
  // silently override the refreshed dark-first workspace.
  useEffect(()=>{
    const savedTheme=localStorage.getItem("ig-study-theme-v2");
    if(savedTheme==="light"||savedTheme==="dark") setTheme(savedTheme);
    else localStorage.setItem("ig-study-theme-v2","dark");
  },[]);
  useEffect(()=>{
    document.documentElement.dataset.theme=theme;
    document.documentElement.style.colorScheme=theme;
    localStorage.setItem("ig-study-theme-v2",theme);
  },[theme]);

  const loadCore=useCallback(async()=>{
    setIsLoading(true);
    const endpoints=[
      {url:"/api/subjects",label:t("subjects","المواد")},
      {url:"/api/files",label:t("files","الملفات")},
      {url:"/api/dashboard",label:t("dashboard","لوحة العمل")},
      {url:"/api/library-structure",label:t("library structure","هيكل المكتبة")}
    ];
    try{
      const payloads=await Promise.all(endpoints.map(async endpoint=>{
        let response:Response;
        try{
          response=await fetch(endpoint.url,{cache:"no-store"});
        }catch{
          throw new Error((language==="ar"?"تعذر الاتصال أثناء تحميل ":"Could not connect while loading ")+endpoint.label);
        }
        if(response.status===401){
          window.location.href="/login";
          return null;
        }
        if(!response.ok){
          const details=await response.json().catch(()=>({}));
          throw new Error(endpoint.label+": "+(details.error||("HTTP "+response.status)));
        }
        try{
          return await response.json();
        }catch{
          throw new Error((language==="ar"?"استجابة غير صالحة من ":"Invalid response from ")+endpoint.label);
        }
      }));
      if(payloads.some(value=>value===null))return;
      const [subjectsData,filesData,dashboardData,structureData]=payloads as [
        {subjects?:Subject[]},{files?:FileItem[]},{stats?:typeof stats,activity?:ActivityItem[]},{levels?:Level[],terms?:Term[]}
      ];
      const nextSubjects:Subject[]=subjectsData.subjects||[];
      const nextLevels:Level[]=structureData.levels||[];
      const nextTerms:Term[]=structureData.terms||[];
      setSubjects(nextSubjects);
      setFiles(filesData.files||[]);
      setStats(dashboardData.stats||{subjects:0,files:0,notes:0,bytes:0});
      setActivity(dashboardData.activity||[]);
      setLevels(nextLevels);
      setTerms(nextTerms);
      setSelectedSubject(old=>old&&nextSubjects.some(subject=>subject.id===old)?old:"");
      setSelectedLevel(old=>old&&nextLevels.some(level=>level.id===old)?old:"");
      setSelectedTerm(old=>old&&nextTerms.some(term=>term.id===old)?old:"");
      setError("");
    }catch(loadError){
      setError(loadError instanceof Error?loadError.message:(language==="ar"?"تعذر تحميل مساحة العمل. حاول مرة أخرى.":"Unable to load the workspace. Please retry."));
    }finally{
      setIsLoading(false);
    }
  },[language,t]);
  useEffect(()=>{void loadCore();},[loadCore]);
  useEffect(()=>{if(section==="notes"&&selectedSubject)fetch("/api/notes?subjectId="+selectedSubject).then(r=>r.json()).then(d=>setNotes(d.notes||[])).catch(()=>setNotes([]));},[section,selectedSubject]);
  useEffect(()=>{if(section==="members"&&user.role==="owner")Promise.all([fetch("/api/users"),fetch("/api/invitations")]).then(async r=>{const a=await r[0].json(),b=await r[1].json();setMembers(a.users||[]);setInvites(b.invitations||[]);}).catch(()=>{});},[section,user.role]);
  useEffect(()=>{if(section==="trash")fetch("/api/trash").then(r=>r.json()).then(d=>setTrash(d.files||[])).catch(()=>setTrash([]));},[section]);
  useEffect(()=>{if(section==="recent")fetch("/api/recent",{cache:"no-store"}).then(r=>r.json()).then(d=>setRecentFiles(d.files||[])).catch(()=>setRecentFiles([]));},[section]);

  const filtered=useMemo(()=>{
    let list=section==="recent"?recentFiles:files;
    if(section==="audio")list=list.filter(f=>f.content_type.startsWith("audio/"));
    if(section==="images")list=list.filter(f=>f.content_type.startsWith("image/"));
    if(section==="library"){
      if(selectedLevel)list=list.filter(f=>f.level_id===selectedLevel);
      if(selectedTerm)list=list.filter(f=>f.term_id===selectedTerm);
      if(selectedSubject)list=list.filter(f=>f.subject_id===selectedSubject);
      if(academicKind!=="all")list=list.filter(f=>(f.academic_type||"other")===academicKind);
    }
    if(section==="favorites")list=list.filter(f=>f.is_favorite);
    if(search.trim()){const q=search.toLowerCase();list=list.filter(f=>(f.file_name||"").toLowerCase().includes(q)||(f.subject_name||"").toLowerCase().includes(q)||(f.level_name||"").toLowerCase().includes(q)||(f.term_name||"").toLowerCase().includes(q)||(f.folder_path||f.folder_name||"").toLowerCase().includes(q)||(f.description||"").toLowerCase().includes(q)||(f.tags||[]).some(tag=>tag.toLowerCase().includes(q)));}
    return list;
  },[files,recentFiles,section,selectedLevel,selectedTerm,selectedSubject,academicKind,search]);
  const canUpload=user.role==="owner"||(user.role==="editor"&&user.can_upload);
  const open=(m:typeof modal)=>{setError("");if(m==="subject")setSubjectTermId(selectedTerm||terms[0]?.id||"");setModal(m);};
  const go=(s:string)=>{setSection(s);setSearch("");setMobileOpen(false);setError("");};

  async function createSubject(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");try{const r=await fetch("/api/subjects",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:subjectName,description:subjectDescription,termId:subjectTermId})});const d=await r.json();if(!r.ok)throw new Error(d.error);setSubjectName("");setSubjectDescription("");setSubjectTermId("");setSelectedSubject(d.subject.id);setSelectedTerm(d.subject.term_id||"");setSelectedLevel(d.subject.level_id||"");setModal(null);setSection("library");await loadCore();}catch(e){setError(e instanceof Error?e.message:"Unable to create subject.");}finally{setBusy(false);}}
  async function createNote(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");try{const r=await fetch("/api/notes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({subjectId:selectedSubject,title:noteTitle,body:noteBody})});const d=await r.json();if(!r.ok)throw new Error(d.error);setNotes(old=>[d.note,...old]);setStats(old=>({...old,notes:old.notes+1}));setNoteTitle("");setNoteBody("");setModal(null);}catch(e){setError(e instanceof Error?e.message:"Unable to save note.");}finally{setBusy(false);}}
  async function createInvite(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");try{const r=await fetch("/api/invitations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:inviteUsername,role:inviteRole,canUpload:inviteUpload})});const d=await r.json();if(!r.ok)throw new Error(d.error);setInviteUrl(d.inviteUrl);setInvites(old=>[d.invitation,...old]);}catch(e){setError(e instanceof Error?e.message:"Unable to create invitation.");}finally{setBusy(false);}}
  async function doUpload(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!uploadFiles||!uploadFiles.length||!uploadSubject){
      setError("Choose a subject and at least one file.");
      return;
    }
    setBusy(true);
    setError("");
    const selectedFiles=Array.from(uploadFiles);
    setUploadQueue(selectedFiles.map(file=>({name:file.name,status:"queued" as const})));
    let uploaded=0;
    let completed=0;
    let nextIndex=0;
    const failures:string[]=[];

    const worker=async()=>{
      while(true){
        const index=nextIndex++;
        if(index>=selectedFiles.length)return;
        const file=selectedFiles[index];
        setUploadQueue(queue=>queue.map((item,i)=>i===index?{...item,status:"uploading"}:item));
        try{
          await upload(file.name,file,{
            access:"private",
            handleUploadUrl:"/api/upload",
            clientPayload:JSON.stringify({subjectId:uploadSubject,folderId:uploadFolderId,fileName:file.name,academicType:uploadAcademicType,replaceFileId:uploadReplaceFileId})
          });
          uploaded++;
          setUploadQueue(queue=>queue.map((item,i)=>i===index?{...item,status:"done"}:item));
        }catch(err){
          failures.push(file.name+": "+(err instanceof Error?err.message:"Upload failed."));
          setUploadQueue(queue=>queue.map((item,i)=>i===index?{...item,status:"error"}:item));
        }finally{
          completed++;
          setUploadStatus(
            (language==="ar"?"جارٍ الرفع: ":"Uploading: ")+completed+"/"+selectedFiles.length
          );
        }
      }
    };

    try{
      await Promise.all(Array.from({length:Math.min(2,selectedFiles.length)},()=>worker()));
      await loadCore();
      if(section==="recent")fetch("/api/recent",{cache:"no-store"}).then(r=>r.json()).then(d=>setRecentFiles(d.files||[])).catch(()=>{});
      setUploadStatus(
        language==="ar"
          ?"تم رفع "+uploaded+" من "+selectedFiles.length+" ملف"
          :"Uploaded "+uploaded+" of "+selectedFiles.length+" files"
      );
      if(failures.length){
        setError(failures.slice(0,3).join(" · "));
      }else{
        setModal(null);
        setUploadFiles(null);
        setUploadQueue([]);
      }
    }catch(err){
      setError(err instanceof Error?err.message:"Unable to finish uploading files.");
    }finally{
      setBusy(false);
    }
  }
  async function trashFile(id:string){if(!confirm(language==="ar"?"نقل الملف إلى سلة المحذوفات؟":"Move this file to Trash?"))return;const r=await fetch("/api/files",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});if(r.ok){setFiles(old=>old.filter(f=>f.id!==id));setStats(old=>({...old,files:Math.max(0,old.files-1)}));}else{const d=await r.json();setError(d.error||"Unable to delete file.");}}
  async function toggleFavorite(id:string,isFavorite:boolean){const r=await fetch("/api/favorites",{method:isFavorite?"DELETE":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({fileId:id})});const d=await r.json().catch(()=>({}));if(!r.ok){setError(d.error||"Unable to update favorite.");return;}setFiles(old=>old.map(file=>file.id===id?{...file,is_favorite:!isFavorite}:file));setRecentFiles(old=>old.map(file=>file.id===id?{...file,is_favorite:!isFavorite}:file));}
  async function updateAcademicType(id:string,academicType:string){const file=files.find(item=>item.id===id);if(!file)return;const r=await fetch("/api/files",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,subjectId:file.subject_id,academicType})});const d=await r.json().catch(()=>({}));if(!r.ok){setError(d.error||"Unable to update study type.");return;}setFiles(old=>old.map(item=>item.id===id?{...item,academic_type:academicType}:item));setRecentFiles(old=>old.map(item=>item.id===id?{...item,academic_type:academicType}:item));}
  async function restore(id:string){const r=await fetch("/api/trash",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});if(r.ok){setTrash(old=>old.filter(f=>f.id!==id));loadCore();}else setError("Unable to restore file.");}
  async function logout(){await fetch("/api/auth/logout",{method:"POST"});window.location.href="/login";}
  function startUpload(folderId:string|null=null,folderLabel="",replaceFileId:string|null=null,academicType="other",targetSubjectId:string|null=null){
    const preferred=subjects.find(subject=>subject.id===(targetSubjectId||selectedSubject));
    const fallback=preferred||subjects[0];
    const levelId=preferred?.level_id||selectedLevel||fallback?.level_id||levels[0]?.id||"";
    const termId=preferred?.term_id||selectedTerm||fallback?.term_id||terms.find(term=>term.level_id===levelId)?.id||"";
    const subjectId=preferred?.id||subjects.find(subject=>subject.term_id===termId)?.id||"";
    setUploadLevel(levelId);setUploadTerm(termId);setUploadSubject(subjectId);
    setUploadFolderId(folderId);setUploadFolderLabel(folderLabel||(subjectId?(subjects.find(subject=>subject.id===subjectId)?.name||""):""));
    setUploadFiles(null);setUploadQueue([]);setUploadAcademicType(academicType);setUploadReplaceFileId(replaceFileId);setUploadDragActive(false);setUploadStatus("");open("upload");
  }

  const title=t(nav.find(n=>n.id===section)?.label||"Overview",({overview:"نظرة عامة",library:"مكتبتي",audio:"مكتبة الصوتيات",images:"أرشيف الصور",notes:"الملاحظات",recent:"الملفات الأخيرة",favorites:"المفضلة",members:"الأعضاء",trash:"سلة المحذوفات",settings:"الإعدادات"} as Record<string,string>)[section]||"نظرة عامة");
  const hello=user.name.split(" ")[0]||"there";

  return <div className="app-frame">
    <aside className={"sidebar "+(mobileOpen?"open":"")}>
      <div className="brand"><div className="brand-mark">iG</div><div><div className="brand-name">iG Study</div><div className="brand-sub">{t("Academic workspace","مساحة أكاديمية")}</div></div></div>
      {["Workspace","Content","Manage"].map(group=><div key={group}><div className="nav-label">{t(group,group==="Workspace"?"مساحة العمل":group==="Content"?"المحتوى":"الإدارة")}</div><div className="nav-list">{nav.filter(n=>n.group===group&&(n.id!=="members"||user.role==="owner")).map(item=>{const I=item.icon;return <button key={item.id} className={"nav-link "+(section===item.id?"active":"")} onClick={()=>go(item.id)}><I size={17}/>{t(item.label,({overview:"نظرة عامة",library:"مكتبتي",audio:"مكتبة الصوتيات",images:"أرشيف الصور",notes:"الملاحظات",recent:"الملفات الأخيرة",favorites:"المفضلة",members:"الأعضاء",trash:"سلة المحذوفات",settings:"الإعدادات"} as Record<string,string>)[item.id]||item.label)}</button>;})}</div></div>)}
      <div className="nav-spacer"/>
      <div className="sidebar-bottom"><div className="member-mini"><div className="avatar">{user.name.charAt(0).toUpperCase()}</div><div style={{minWidth:0,flex:1}}><div className="member-name">{user.name}</div><div className="member-role">{t(user.role,user.role==="owner"?"المالك":user.role==="editor"?"محرر":"مشاهد")}</div></div><button className="icon-btn" style={{width:30,height:30}} title={t("Sign out","تسجيل الخروج")} onClick={logout}><LogOut size={14}/></button></div><button className="nav-link" onClick={()=>setTheme(theme==="dark"?"light":"dark")}>{theme==="dark"?<Sun size={17}/>:<Moon size={17}/>}{t("Switch to "+(theme==="dark"?"light":"dark")+" mode","التبديل إلى الوضع "+(theme==="dark"?"الفاتح":"الداكن"))}</button></div>
    </aside>
    {mobileOpen&&<button aria-label={t("Close menu","إغلاق القائمة")} onClick={()=>setMobileOpen(false)} style={{position:"fixed",inset:0,zIndex:20,border:0,background:"rgba(0,0,0,.45)"}}/>}
    <main className="main-area">
      <header className="topbar"><div style={{display:"flex",alignItems:"center",gap:12}}><button className="icon-btn mobile-toggle" onClick={()=>setMobileOpen(true)}><Menu size={17}/></button><div className="breadcrumb"><span>iG Study</span><ChevronRight size={13}/><strong>{title}</strong></div></div><div className="top-actions"><label className="search-box"><Search size={15}/><input placeholder={t("Search your library…","ابحث في مكتبتك…")} value={search} onChange={e=>setSearch(e.target.value)}/></label><button className="secondary-btn" style={{whiteSpace:"nowrap"}} onClick={()=>setLanguage(language==="ar"?"en":"ar")} title={t("Switch language","تغيير اللغة")}>{language==="ar"?"English":"العربية"}</button><button className="icon-btn" onClick={()=>setTheme(theme==="dark"?"light":"dark")} title={t("Toggle theme","تغيير المظهر")}>{theme==="dark"?<Sun size={16}/>:<Moon size={16}/>}</button>{canUpload&&section!=="library"&&section!=="favorites"&&section!=="recent"&&<button className="primary-btn" onClick={()=>startUpload()}><UploadCloud size={15}/><span>{t("Upload","رفع ملف")}</span></button>}</div></header>
      <div className="content">
        {isLoading&&<div className="workspace-loading"><span className="workspace-loading-dot"/>{t("Syncing workspace…","جارٍ تحديث مساحة العمل…")}</div>}
        {error&&<div className="inline-error workspace-error"><span>{language==="ar"?"حدث خطأ: "+error:error}</span><div><button className="text-link" onClick={()=>void loadCore()}>{t("Retry","إعادة المحاولة")}</button><button className="text-link" onClick={()=>setError("")}>{t("Dismiss","إخفاء")}</button></div></div>}
        {section==="overview"&&<><PageHeading eyebrow={t("Your workspace","مساحة العمل")} title={t("Good to see you, "+hello+".","مرحبًا بعودتك، "+hello+".")} description={t("Your college materials, neatly collected and ready when you need them.","مواد دراستك وملفاتك كلها منظمة وجاهزة وقت ما تحتاجها.")} right={<button className="secondary-btn" onClick={()=>loadCore()}><Activity size={14}/> {t("Refresh","تحديث")}</button>}/><div className="hero-card"><div className="hero-copy"><div className="hero-kicker">{t("A calmer way to study","طريقة أهدأ لتنظيم دراستك")}</div><h2 className="hero-title">{t("Your knowledge, in one place.","كل معرفتك في مكان واحد.")}</h2><div className="hero-description">{t("Keep every lecture, recording, image, and important thought organized in your private academic library.","نظّم المحاضرات والتسجيلات والصور وملاحظاتك داخل مكتبتك الأكاديمية الخاصة.")}</div></div><div className="hero-orb"><BookOpen size={37}/></div></div><div className="stats-grid"><Stat icon={BookOpen} label={t("Subjects","المواد")} value={String(stats.subjects)} foot={t("Organized study areas","مواد دراسية منظمة")}/><Stat icon={FileText} label={t("Files & media","الملفات والوسائط")} value={String(stats.files)} foot={t("Across your library","في مكتبتك")}/><Stat icon={StickyNote} label={t("Notes","الملاحظات")} value={String(stats.notes)} foot={t("Saved knowledge","ملاحظاتك المحفوظة")}/><Stat icon={HardDrive} label={t("Storage used","المساحة المستخدمة")} value={bytes(stats.bytes)} foot={t("Expandable cloud storage","تخزين سحابي قابل للتوسع")}/></div><div className="section-row"><div><div className="section-title">{t("Your subjects","موادك الدراسية")}</div><div className="section-subtitle">{t("Jump back into a study area","ارجع بسرعة إلى أي مادة")}</div></div>{user.role==="owner"&&<button className="text-link" onClick={()=>open("subject")}>{t("+ Add subject","إضافة مادة")}</button>}</div>{subjects.length?<div className="subject-grid">{subjects.slice(0,6).map(s=><button className="subject-card" key={s.id} onClick={()=>{setSelectedSubject(s.id);go("library");}}><div className="subject-icon"><FolderOpen size={18}/></div><div className="subject-name">{s.name}</div><div className="subject-meta"><span>{s.file_count||0} {t("files","ملف")}</span><span>{t("Open","فتح")} <ArrowUpRight size={11}/></span></div></button>)}</div>:<Empty icon={Library} title={t("Your library is ready","مكتبتك جاهزة")} text={t("Create your first subject to start organizing lectures, images, audio, and notes.","أنشئ أول مادة لتبدأ تنظيم المحاضرات والصور والتسجيلات والملاحظات.")} action={user.role==="owner"?()=>open("subject"):undefined} actionLabel={t("Create first subject","إنشاء أول مادة")}/>}<div className="split-grid" style={{marginTop:25}}><div className="panel"><div className="panel-head"><span className="panel-title">{t("Recent files","أحدث الملفات")}</span><button className="text-link" onClick={()=>go("library")}>{t("View library","عرض المكتبة")}</button></div><div className="file-list">{files.slice(0,5).map(f=><FileRow language={language} key={f.id} item={f} onOpen={()=>window.open("/api/files/stream?pathname="+encodeURIComponent(f.pathname),"_blank")} onDelete={()=>trashFile(f.id)}/>) }{!files.length&&<div style={{padding:16}}><Empty icon={File} title={t("No files yet","لا توجد ملفات بعد")} text={t("Uploaded material will appear here.","ستظهر الملفات التي ترفعها هنا.")}/></div>}</div></div><div className="panel"><div className="panel-head"><span className="panel-title">{t("Recent activity","النشاط الأخير")}</span><Activity size={15}/></div><div className="panel-body">{activity.length?activity.slice(0,7).map((a,i)=><div className="activity-item" key={i}><span className="activity-dot"/><span className="activity-text"><b>{a.user_name||"A member"}</b> {activityLabel(a.action,language)}{a.details?.name?" · "+a.details.name:""}</span><span className="activity-time">{ago(a.created_at,language)}</span></div>):<p className="muted" style={{fontSize:11}}>{t("Activity appears here as your team works.","سيظهر النشاط هنا أثناء استخدام الفريق.")}</p>}</div></div></div></>}

        {(section==="library"||section==="favorites"||section==="recent")&&<LibraryWorkspace
          language={language}
          t={t}
          levels={levels}
          terms={terms}
          subjects={subjects}
          files={filtered}
          selectedLevel={selectedLevel}
          selectedTerm={selectedTerm}
          selectedSubject={selectedSubject}
          fileKind={fileKind}
          academicKind={academicKind}
          favoritesOnly={section==="favorites"}
          recentOnly={section==="recent"}
          canManage={user.role==="owner"}
          canUpload={canUpload}
          onLevelChange={id=>{setSelectedLevel(id);setSelectedTerm("");setSelectedSubject("");}}
          onTermChange={id=>{setSelectedTerm(id);setSelectedSubject("");}}
          onSubjectChange={setSelectedSubject}
          onFileKindChange={setFileKind}
          onAcademicKindChange={setAcademicKind}
          onToggleFavorite={toggleFavorite}
          onAcademicTypeChange={updateAcademicType}
          onUpload={startUpload}
          onRefresh={loadCore}
          onOpenFile={file=>window.open("/api/files/stream?pathname="+encodeURIComponent(file.pathname),"_blank")}
          onDeleteFile={trashFile}
        />}

        {(section==="audio"||section==="images")&&<><PageHeading eyebrow={t("Media archive","أرشيف الوسائط")} title={section==="audio"?"Audio Library":"Image Archive"} description={section==="audio"?"Listen to class recordings and revisit explanations.":"A dedicated place for practical images, diagrams, and references."} right={canUpload?<button className="primary-btn" onClick={()=>{setUploadSubject(selectedSubject||subjects[0]?.id||"");open("upload");}}><UploadCloud size={15}/> {t("Upload media","رفع وسائط")}</button>:undefined}/><div className="toolbar"><select className="filter-select" style={{width:220}} value={selectedSubject} onChange={e=>setSelectedSubject(e.target.value)}><option value="">{t("All subjects","كل المواد")}</option>{subjects.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select><span className="pill">{filtered.length} items</span></div><div className="panel"><div className="file-list">{filtered.filter(f=>!selectedSubject||f.subject_id===selectedSubject).map(f=><FileRow language={language} key={f.id} item={f} onOpen={()=>window.open("/api/files/stream?pathname="+encodeURIComponent(f.pathname),"_blank")} onDelete={()=>trashFile(f.id)}/>) }{!filtered.filter(f=>!selectedSubject||f.subject_id===selectedSubject).length&&<div style={{padding:18}}><Empty icon={section==="audio"?AudioLines:ImageIcon} title={section==="audio"?"No recordings yet":"No images yet"} text={t("Uploaded media of this type will be collected here.","ستظهر هنا الوسائط من هذا النوع.")}/></div>}</div></div></>}

        {section==="notes"&&<><PageHeading eyebrow={t("Your thoughts","أفكارك وملاحظاتك")} title={t("Notes","الملاحظات")} description={t("Keep summaries, reminders, and details beside your study material.","احتفظ بالملخصات والتذكيرات والتفاصيل بجانب موادك الدراسية.")} right={<button className="primary-btn" onClick={()=>open("note")}><Plus size={15}/> {t("New note","ملاحظة جديدة")}</button>}/><div className="toolbar"><select className="filter-select" style={{width:230}} value={selectedSubject} onChange={e=>setSelectedSubject(e.target.value)}><option value="">{t("Select subject","اختر المادة")}</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>{notes.length?<div className="subject-grid">{notes.map(n=><article className="note-card" key={n.id}><h3>{n.title}</h3><p>{n.body||"No content yet."}</p><div className="file-meta" style={{marginTop:12}}>{ago(n.updated_at,language)}</div></article>)}</div>:<Empty icon={StickyNote} title={t("No notes here yet","لا توجد ملاحظات بعد")} text={t("Select a subject and create your first study note.","اختر مادة وأنشئ أول ملاحظة دراسية.")} action={selectedSubject?()=>open("note"):undefined} actionLabel={t("Write a note","كتابة ملاحظة")}/>}</>}

        {section==="members"&&<><PageHeading eyebrow={t("Private access","الوصول الخاص")} title={t("Members","الأعضاء")} description={t("Invite up to four people and decide whether they can upload or only view.","ادعُ حتى أربعة أشخاص وحدد إذا كان بإمكانهم الرفع أو المشاهدة فقط.")} right={<button className="primary-btn" onClick={()=>open("invite")}><Plus size={15}/> {t("Invite member","دعوة عضو")}</button>}/><div className="panel"><div className="panel-head"><span className="panel-title">{t("Workspace members","أعضاء مساحة العمل")}</span><span className="pill">{members.length} / 5 {t("accounts","حسابات")}</span></div><div className="file-list">{members.map(m=><div className="file-row" key={m.id}><div className="avatar">{m.name.charAt(0).toUpperCase()}</div><div className="file-info"><div className="file-name">{m.name} {m.id===user.id?t("(you)","(أنت)"): ""}</div><div className="file-meta">@{m.username} · {t(m.role,m.role==="owner"?"المالك":m.role==="editor"?"محرر":"مشاهد")}{m.can_upload?" · "+t("Upload enabled","الرفع متاح"):""}</div></div><span className="pill">{m.is_active?t("Active","نشط"):t("Suspended","موقوف")}</span>{m.id!==user.id&&<button className="secondary-btn" onClick={async()=>{const r=await fetch("/api/users",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:m.id,isActive:!m.is_active})});if(r.ok)setMembers(old=>old.map(x=>x.id===m.id?{...x,is_active:!x.is_active}:x));}}>{m.is_active?t("Suspend","إيقاف"):t("Restore","إعادة تفعيل")}</button>}</div>)}</div></div><div className="panel" style={{marginTop:15}}><div className="panel-head"><span className="panel-title">{t("Invitations","الدعوات")}</span><span className="muted" style={{fontSize:10}}>{t("Single-use · "+t("72 hours","72 ساعة")+"","استخدام مرة واحدة · 72 ساعة")}</span></div><div className="file-list">{invites.map(i=><div className="file-row" key={i.id}><div className="file-type"><Users size={16}/></div><div className="file-info"><div className="file-name">@{i.username}</div><div className="file-meta">{t(i.role,i.role==="editor"?"محرر":"مشاهد")}{i.can_upload?" · "+t("Upload enabled","الرفع متاح"):""}</div></div><span className="pill">{i.accepted_at?t("Accepted","تم القبول"):t("Pending","معلّقة")}</span></div>)}{!invites.length&&<p className="muted" style={{padding:16,fontSize:11}}>{t("No invitations yet.","لا توجد دعوات بعد.")}</p>}</div></div></>}

        {section==="trash"&&<><PageHeading eyebrow={t("Recovery","الاستعادة")} title={t("Trash","سلة المحذوفات")} description={t("Restore files that were moved out of your active library.","استعد الملفات التي تم نقلها خارج مكتبتك النشطة.")}/><div className="panel"><div className="file-list">{trash.map(f=><div className="file-row" key={f.id}><div className="file-type"><Trash2 size={16}/></div><div className="file-info"><div className="file-name">{f.file_name}</div><div className="file-meta">{f.subject_name} · Deleted</div></div><button className="secondary-btn" onClick={()=>restore(f.id)}><RotateCcw size={14}/> Restore</button></div>)}{!trash.length&&<div style={{padding:18}}><Empty icon={Trash2} title={t("Trash is empty","سلة المحذوفات فارغة")} text={t("Deleted files will appear here so you can restore them.","ستظهر الملفات المحذوفة هنا لتتمكن من استعادتها.")}/></div>}</div></div></>}

        {section==="settings"&&<><PageHeading eyebrow={t("Preferences","التفضيلات")} title={t("Settings","الإعدادات")} description={t("Make the workspace comfortable for the way you study.","اضبط مساحة العمل بالطريقة المناسبة لك.")}/><div className="panel" style={{padding:"6px 18px"}}><Setting label={t("Appearance","المظهر")} desc={t("Choose your preferred interface theme.","اختر مظهر الواجهة المفضل لديك.")} action={<button className="secondary-btn" onClick={()=>setTheme(theme==="dark"?"light":"dark")}>{theme==="dark"?<Sun size={14}/>:<Moon size={14}/>} {theme==="dark"?"Light mode":"Dark mode"}</button>}/><Setting label={t("Language","اللغة")} desc={t("Switch between English and Arabic.","التبديل بين العربية والإنجليزية.")} action={<button className="secondary-btn" onClick={()=>setLanguage(language==="ar"?"en":"ar")}>{language==="ar"?"English":"العربية"}</button>}/><Setting label={t("Account","الحساب")} desc={"@"+user.username+" · "+t(user.role,user.role==="owner"?"المالك":user.role==="editor"?"محرر":"مشاهد")} action={<button className="secondary-btn" onClick={logout}><LogOut size={14}/> {t("Sign out","تسجيل الخروج")}</button>}/><Setting label={t("Workspace privacy","خصوصية مساحة العمل")} desc={t("Invitation-only access · maximum five accounts.","الدخول بالدعوات فقط · بحد أقصى خمسة حسابات.")} action={<span className="pill"><LockKeyhole size={11}/> Private</span>}/><Setting label={t("Storage","التخزين")} desc={t("Vercel Blob private storage, expandable with your plan.","تخزين خاص عبر Vercel Blob قابل للتوسع حسب خطتك.")} action={<span className="pill">{bytes(stats.bytes)} {t("used","مستخدم")}</span>}/></div></>}
      </div>
    </main>

    {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null);}}><div className="modal"><div className="modal-head"><div className="modal-title">{modal==="subject"?t("Create a subject","إنشاء مادة"):modal==="note"?t("New study note","ملاحظة دراسية جديدة"):modal==="upload"?t("Upload study material","رفع محتوى دراسي"):t("Invite a member","دعوة عضو")}</div><button className="icon-btn" onClick={()=>setModal(null)}><X size={16}/></button></div>
      {modal==="subject"&&<form onSubmit={createSubject}><Field label={t("Semester","الفصل الدراسي")}><select className="filter-select" value={subjectTermId} onChange={e=>setSubjectTermId(e.target.value)} required><option value="">{t("Select level and semester","اختر المستوى والفصل")}</option>{terms.map(term=><option value={term.id} key={term.id}>{term.level_name} · {term.name}</option>)}</select></Field><Field label={t("Subject name","اسم المادة")}><input className="field-input" value={subjectName} onChange={e=>setSubjectName(e.target.value)} placeholder={t("e.g. Anatomy","مثال: Anatomy")} required maxLength={80}/></Field><Field label={t("Description (optional)","الوصف (اختياري)")}><textarea className="field-textarea" style={{minHeight:75}} value={subjectDescription} onChange={e=>setSubjectDescription(e.target.value)}/></Field>{error&&<div className="inline-error">{error}</div>}<Actions language={language} busy={busy} label={t("Create subject","إنشاء المادة")} onCancel={()=>setModal(null)}/></form>}
      {modal==="note"&&<form onSubmit={createNote}><Field label={t("Subject","المادة")}><select className="filter-select" value={selectedSubject} onChange={e=>setSelectedSubject(e.target.value)} required><option value="">{t("Select subject","اختر المادة")}</option>{subjects.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></Field><Field label={t("Title","العنوان")}><input className="field-input" value={noteTitle} onChange={e=>setNoteTitle(e.target.value)} placeholder={t("A clear note title","عنوان واضح للملاحظة")} required maxLength={180}/></Field><Field label={t("Note","الملاحظة")}><textarea className="field-textarea" value={noteBody} onChange={e=>setNoteBody(e.target.value)} placeholder={t("Write your note here…","اكتب ملاحظتك هنا…")}/></Field>{error&&<div className="inline-error">{error}</div>}<Actions language={language} busy={busy} label={t("Save note","حفظ الملاحظة")} onCancel={()=>setModal(null)}/></form>}
      {modal==="upload"&&<form onSubmit={doUpload}>{uploadReplaceFileId&&<div className="upload-destination"><span>{t("Replacing existing file","استبدال ملف موجود")}</span><b>{files.find(file=>file.id===uploadReplaceFileId)?.file_name||t("Selected file","الملف المحدد")}</b><small>{t("The previous version will be kept in version history.","سيتم الاحتفاظ بالنسخة السابقة في سجل النسخ.")}</small></div>}<Field label={t("Study level","المستوى الدراسي")}><select className="filter-select" value={uploadLevel} disabled={!!uploadReplaceFileId} onChange={e=>{const nextLevel=e.target.value;const firstTerm=terms.find(term=>term.level_id===nextLevel);setUploadLevel(nextLevel);setUploadTerm(firstTerm?.id||"");setUploadSubject("");setUploadFolderId(null);setUploadFolderLabel("");}} required><option value="">{t("Select level","اختر المستوى")}</option>{levels.map(level=><option value={level.id} key={level.id}>{level.name}</option>)}</select></Field><Field label={t("Semester","الفصل الدراسي")}><select className="filter-select" value={uploadTerm} disabled={!!uploadReplaceFileId} onChange={e=>{setUploadTerm(e.target.value);setUploadSubject("");setUploadFolderId(null);setUploadFolderLabel("");}} required><option value="">{t("Select semester","اختر الفصل الدراسي")}</option>{terms.filter(term=>term.level_id===uploadLevel).map(term=><option value={term.id} key={term.id}>{term.name}</option>)}</select></Field><Field label={t("Subject","المادة")}><select className="filter-select" value={uploadSubject} disabled={!!uploadReplaceFileId} onChange={e=>{const id=e.target.value;setUploadSubject(id);setUploadFolderId(null);setUploadFolderLabel(subjects.find(subject=>subject.id===id)?.name||"");}} required><option value="">{t("Select subject","اختر المادة")}</option>{subjects.filter(subject=>subject.term_id===uploadTerm).map(subject=><option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></Field>{uploadFolderLabel&&<div className="upload-destination"><span>{t("Upload destination","مكان الرفع")}</span><b>{uploadFolderLabel}</b>{!uploadReplaceFileId && <button type="button" className="text-link" onClick={()=>{setUploadFolderId(null);setUploadFolderLabel(subjects.find(subject=>subject.id===uploadSubject)?.name||"");}}>{t("Use subject root","الرفع في جذر المادة")}</button>}</div>}<Field label={t("Study content type","نوع المحتوى الدراسي")}><select className="filter-select" value={uploadAcademicType} onChange={e=>setUploadAcademicType(e.target.value)}><option value="lecture">{t("Lecture","محاضرة")}</option><option value="summary">{t("Summary","ملخص")}</option><option value="section">{t("Practical / Section","عملي / سكشن")}</option><option value="exam">{t("Exam","امتحان")}</option><option value="assignment">{t("Assignment","تكليف")}</option><option value="reference">{t("Reference","مرجع")}</option><option value="other">{t("Other","أخرى")}</option></select></Field><Field label={t("Choose multiple files — up to 250 MB each","اختر عدة ملفات — حتى 250 ميجابايت للملف")}><label className={"upload-picker "+(uploadDragActive?"dragging":"")} onDragOver={e=>{e.preventDefault();setUploadDragActive(true);}} onDragLeave={e=>{e.preventDefault();setUploadDragActive(false);}} onDrop={e=>{e.preventDefault();setUploadDragActive(false);const picked=Array.from(e.dataTransfer.files||[]);if(!picked.length)return;const transfer=new DataTransfer();picked.forEach(file=>transfer.items.add(file));setUploadFiles(transfer.files);setUploadQueue(picked.map(file=>({name:file.name,status:"queued" as const})));}}><span className="upload-picker-icon"><UploadCloud size={20}/></span><span className="upload-picker-copy"><b>{uploadFiles?.length ? t(uploadFiles.length+" files selected", "تم تحديد "+uploadFiles.length+" ملفات") : t("Choose files", "اختيار الملفات")}</b><small>{t("PDF, documents, images, audio, video and archives", "PDF ومستندات وصور وصوتيات وفيديو وملفات مضغوطة")}</small></span><input type="file" multiple onChange={e=>{const picked=Array.from(e.target.files||[]);setUploadFiles(e.target.files);setUploadQueue(picked.map(file=>({name:file.name,status:"queued" as const})));}} aria-label={t("Choose files to upload","اختر الملفات للرفع")}/></label></Field>{uploadQueue.length>0&&<div className="upload-queue"><div className="upload-queue-head"><b>{t("Upload queue","قائمة الرفع")}</b><span>{uploadQueue.filter(item=>item.status==="done"||item.status==="error").length} / {uploadQueue.length}</span></div><div className="upload-progress-track"><span style={{width:(uploadQueue.filter(item=>item.status==="done"||item.status==="error").length/uploadQueue.length*100)+"%"}}/></div><div className="upload-queue-list">{uploadQueue.map((item,index)=><div className="upload-queue-item" key={index}><span className="upload-queue-name">{item.name}</span><small className={"upload-state "+item.status}>{item.status==="queued"?t("Waiting","في الانتظار"):item.status==="uploading"?t("Uploading","جارٍ الرفع"):item.status==="done"?t("Complete","اكتمل"):t("Failed","فشل")}</small></div>)}</div></div>}<p className="muted" style={{fontSize:10,lineHeight:1.6}}>{t("Exact file fingerprints are calculated after upload to identify identical copies. Uploads run two at a time to keep mobile smooth.","يتم حساب بصمة الملف بعد الرفع لاكتشاف النسخ المتطابقة بدقة. يتم رفع ملفين في نفس الوقت للحفاظ على سلاسة الموبايل.")}</p>{uploadStatus&&<div className="inline-success">{uploadStatus}</div>}{error&&<div className="inline-error">{error}</div>}<Actions language={language} busy={busy} label={t("Start upload","بدء الرفع")} onCancel={()=>setModal(null)} extra={<UploadCloud size={14}/>}/></form>}
      {modal==="invite"&&<form onSubmit={createInvite}><Field label={t("Username","اسم المستخدم")}><input className="field-input" value={inviteUsername} onChange={e=>setInviteUsername(e.target.value)} placeholder={t("member_name","اسم_العضو")} minLength={3} maxLength={24} pattern="[A-Za-z0-9_.-]{3,24}" autoComplete="off" required/></Field><Field label={t("Workspace role","دور العضو")}><select className="filter-select" value={inviteRole} onChange={e=>{setInviteRole(e.target.value);if(e.target.value==="viewer")setInviteUpload(false);}}><option value="viewer">{t("Viewer — read only","مشاهد — عرض فقط")}</option><option value="editor">{t("Editor — assigned editing rights","محرر — صلاحيات تعديل محددة")}</option></select></Field><label style={{display:"flex",alignItems:"center",gap:9,fontSize:11,color:"var(--soft)"}}><input type="checkbox" checked={inviteUpload} disabled={inviteRole!=="editor"} onChange={e=>setInviteUpload(e.target.checked)}/> Allow file uploads</label>{error&&<div className="inline-error">{error}</div>}{inviteUrl&&<div className="inline-success"><b>{t("Invitation link created","تم إنشاء رابط الدعوة")}</b><div style={{margin:"7px 0",overflowWrap:"anywhere"}}>{inviteUrl}</div><button type="button" className="secondary-btn" onClick={()=>navigator.clipboard.writeText(inviteUrl)}>{t("Copy invite link","نسخ رابط الدعوة")}</button></div>}<Actions language={language} busy={busy} label={t("Create invitation","إنشاء الدعوة")} onCancel={()=>setModal(null)}/></form>}
    </div></div>}
  </div>;
}

function PageHeading({eyebrow,title,description,right}:{eyebrow:string;title:string;description:string;right?:React.ReactNode}){return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1 className="page-title">{title}</h1><p className="page-description">{description}</p></div>{right}</div>;}
function Stat({icon:Icon,label,value,foot}:{icon:React.ElementType;label:string;value:string;foot:string}){return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-icon"><Icon size={16}/></span></div><div className="stat-value">{value}</div><div className="stat-foot">{foot}</div></div>;}
function Empty({icon:Icon,title,text,action,actionLabel}:{icon:React.ElementType;title:string;text:string;action?:()=>void;actionLabel?:string}){return <div className="empty-state"><div className="empty-icon"><Icon size={20}/></div><div className="empty-title">{title}</div><p className="empty-description">{text}</p>{action&&<button className="secondary-btn" style={{marginTop:14}} onClick={action}><Plus size={13}/>{actionLabel}</button>}</div>;}
function FileRow({item,onOpen,onDelete,language}:{item:FileItem;onOpen:()=>void;onDelete:()=>void;language:"en"|"ar"}){return <div className="file-row"><div className="file-type"><FileIcon type={item.content_type}/></div><div className="file-info"><div className="file-name">{item.file_name}</div><div className="file-meta">{item.subject_name} · {bytes(item.size_bytes)} · {ago(item.created_at,language)}</div></div><button className="icon-btn" style={{width:32,height:32}} onClick={onOpen} title={language==="ar"?"فتح الملف":"Open file"}><ArrowUpRight size={14}/></button><button className="icon-btn" style={{width:32,height:32}} onClick={onDelete} title={language==="ar"?"نقل إلى سلة المحذوفات":"Move to trash"}><Trash2 size={14}/></button></div>;}
function Field({label,children}:{label:string;children:React.ReactNode}){return <div className="form-field"><label className="field-label">{label}</label>{children}</div>;}
function Actions({busy,label,onCancel,extra,language}:{busy:boolean;label:string;onCancel:()=>void;extra?:React.ReactNode;language:"en"|"ar"}){return <div className="modal-actions"><button type="button" className="secondary-btn" onClick={onCancel}>{language==="ar"?"إلغاء":"Cancel"}</button><button className="primary-btn" disabled={busy}>{busy?(language==="ar"?"يرجى الانتظار…":"Please wait…"):label}{extra}</button></div>;}
function Setting({label,desc,action}:{label:string;desc:string;action:React.ReactNode}){return <div className="settings-row"><div><b>{label}</b><div className="section-subtitle">{desc}</div></div>{action}</div>;}
