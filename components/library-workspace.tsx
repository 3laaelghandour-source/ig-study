"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight, AudioLines, BookOpen, File, FileImage, FileText,
  FolderOpen, Image as ImageIcon, Layers3, Pencil, Plus, RefreshCw,
  Trash2, UploadCloud, Video
} from "lucide-react";

type Level = { id: string; name: string; sort_order: number; term_count?: number };
type Term = { id: string; level_id: string; level_name?: string; name: string; sort_order: number; subject_count?: number };
type Subject = {
  id: string; name: string; description: string; color: string; file_count: number;
  term_id: string | null; term_name?: string | null; level_id?: string | null; level_name?: string | null;
};
type FileItem = {
  id: string; subject_id: string; subject_name: string; pathname: string; file_name: string;
  content_type: string; size_bytes: string | number; created_at: string;
  term_id?: string | null; term_name?: string | null; level_id?: string | null; level_name?: string | null;
};

type Props = {
  language: "ar" | "en";
  t: (english: string, arabic: string) => string;
  levels: Level[];
  terms: Term[];
  subjects: Subject[];
  files: FileItem[];
  selectedLevel: string;
  selectedTerm: string;
  selectedSubject: string;
  fileKind: string;
  canManage: boolean;
  canUpload: boolean;
  onLevelChange: (id: string) => void;
  onTermChange: (id: string) => void;
  onSubjectChange: (id: string) => void;
  onFileKindChange: (kind: string) => void;
  onUpload: () => void;
  onRefresh: () => Promise<void>;
  onOpenFile: (file: FileItem) => void;
  onDeleteFile: (id: string) => void;
};

function formatBytes(value: number | string) {
  const n = Number(value || 0);
  if (!n) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(4, Math.floor(Math.log(n) / Math.log(1024)));
  return (n / Math.pow(1024, index)).toFixed(index ? 1 : 0) + " " + units[index];
}

function fileIcon(type: string) {
  if (type.startsWith("image/")) return <FileImage size={17}/>;
  if (type.startsWith("audio/")) return <AudioLines size={17}/>;
  if (type.startsWith("video/")) return <Video size={17}/>;
  if (type.includes("pdf") || type.includes("word") || type.includes("powerpoint")) return <FileText size={17}/>;
  return <File size={17}/>;
}

function relativeDate(value: string, language: "ar" | "en") {
  const date = new Date(value);
  return date.toLocaleDateString(language === "ar" ? "ar-EG" : "en-US", { day: "numeric", month: "short", year: "numeric" });
}

export default function LibraryWorkspace(props: Props) {
  const {
    language, t, levels, terms, subjects, files, selectedLevel, selectedTerm,
    selectedSubject, fileKind, canManage, canUpload, onLevelChange, onTermChange,
    onSubjectChange, onFileKindChange, onUpload, onRefresh, onOpenFile, onDeleteFile
  } = props;

  const [manageLevelId, setManageLevelId] = useState("");
  const [manageTermId, setManageTermId] = useState("");
  const [manageSubjectId, setManageSubjectId] = useState("");
  const [levelDraft, setLevelDraft] = useState("");
  const [termDraft, setTermDraft] = useState("");
  const [subjectDraft, setSubjectDraft] = useState("");
  const [subjectDescription, setSubjectDescription] = useState("");
  const [subjectTermId, setSubjectTermId] = useState("");
  const [managerBusy, setManagerBusy] = useState(false);
  const [managerMode, setManagerMode] = useState<"level" | "term" | "subject">("level");
  const [managerError, setManagerError] = useState("");
  const [managerSuccess, setManagerSuccess] = useState("");

  const termsForLevel = useMemo(
    () => terms.filter(term => term.level_id === manageLevelId),
    [terms, manageLevelId]
  );
  const subjectsForTerm = useMemo(
    () => subjectTermId === "__unassigned__"
      ? subjects.filter(subject => !subject.term_id)
      : subjects.filter(subject => subject.term_id === subjectTermId),
    [subjects, subjectTermId]
  );

  const pageSize = 40;
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(files.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleFiles = useMemo(
    () => files.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [files, currentPage]
  );

  useEffect(() => {
    setPage(1);
  }, [files]);

  useEffect(() => {
    setLevelDraft(levels.find(level => level.id === manageLevelId)?.name || "");
  }, [manageLevelId, levels]);

  useEffect(() => {
    setTermDraft(terms.find(term => term.id === manageTermId)?.name || "");
  }, [manageTermId, terms]);

  useEffect(() => {
    const subject = subjects.find(item => item.id === manageSubjectId);
    if (subject) {
      setSubjectDraft(subject.name);
      setSubjectDescription(subject.description || "");
      setSubjectTermId(subject.term_id || "__unassigned__");
    } else {
      setSubjectDraft("");
      setSubjectDescription("");
    }
  }, [manageSubjectId, subjects]);

  useEffect(() => {
    if (manageTermId && !manageSubjectId) setSubjectTermId(manageTermId);
  }, [manageTermId, manageSubjectId]);

  async function send(method: "POST" | "PATCH" | "DELETE", url: string, body: Record<string, string>) {
    setManagerBusy(true);
    setManagerError("");
    setManagerSuccess("");
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("The change could not be saved.", "تعذر حفظ التغيير."));
      await onRefresh();
      setManagerSuccess(t("Saved successfully.", "تم الحفظ بنجاح."));
      return data;
    } catch (error) {
      setManagerError(error instanceof Error ? error.message : t("Something went wrong.", "حدث خطأ غير متوقع."));
      return null;
    } finally {
      setManagerBusy(false);
    }
  }

  async function saveLevel() {
    if (!levelDraft.trim()) return;
    const data = await send(manageLevelId ? "PATCH" : "POST", "/api/library-structure", {
      type: "level", id: manageLevelId, name: levelDraft.trim()
    });
    if (data?.level) setManageLevelId(data.level.id);
  }

  async function deleteLevel() {
    if (!manageLevelId) return;
    if (!window.confirm(t("Delete this level? It must have no semesters.", "حذف هذا المستوى؟ يجب ألا يحتوي على فصول دراسية."))) return;
    const data = await send("DELETE", "/api/library-structure", { type: "level", id: manageLevelId });
    if (data?.ok) setManageLevelId("");
  }

  async function saveTerm() {
    if (!manageLevelId || !termDraft.trim()) return;
    const data = await send(manageTermId ? "PATCH" : "POST", "/api/library-structure", {
      type: "term", id: manageTermId, levelId: manageLevelId, name: termDraft.trim()
    });
    if (data?.term) setManageTermId(data.term.id);
  }

  async function deleteTerm() {
    if (!manageTermId) return;
    if (!window.confirm(t("Delete this semester? It must have no subjects.", "حذف هذا الفصل الدراسي؟ يجب ألا يحتوي على مواد."))) return;
    const data = await send("DELETE", "/api/library-structure", { type: "term", id: manageTermId });
    if (data?.ok) setManageTermId("");
  }

  async function saveSubject() {
    if (!subjectDraft.trim() || !subjectTermId) return;
    const body = { name: subjectDraft.trim(), description: subjectDescription, termId: subjectTermId === "__unassigned__" ? "" : subjectTermId };
    const data = await send(manageSubjectId ? "PATCH" : "POST", "/api/subjects", { ...body, id: manageSubjectId });
    if (data?.subject) setManageSubjectId(data.subject.id);
  }

  async function deleteSubject() {
    if (!manageSubjectId) return;
    if (!window.confirm(t("Remove this subject? It must contain no files or notes.", "حذف هذه المادة؟ يجب ألا تحتوي على ملفات أو ملاحظات."))) return;
    const data = await send("DELETE", "/api/subjects", { id: manageSubjectId });
    if (data?.ok) setManageSubjectId("");
  }

  const visibleLevels = levels;
  const visibleTerms = terms.filter(term => !selectedLevel || term.level_id === selectedLevel);
  const visibleSubjects = subjects.filter(subject =>
    (!selectedLevel || subject.level_id === selectedLevel) &&
    (!selectedTerm || subject.term_id === selectedTerm)
  );

  return <div className="library-workspace">
    <div className="page-heading">
      <div>
        <div className="eyebrow">{t("The collection", "المكتبة الأكاديمية")}</div>
        <h1 className="page-title">{t("My Library", "مكتبتي")}</h1>
        <p className="page-description">{t("Everything in one library, organized by level, semester, and subject.", "كل ملفاتك في مكتبة واحدة، مرتبة حسب المستوى والفصل الدراسي والمادة.")}</p>
      </div>
      <div className="library-heading-actions">
        <button className="secondary-btn" type="button" onClick={() => void onRefresh()}><RefreshCw size={14}/>{t("Refresh", "تحديث")}</button>
        {canUpload && <button className="primary-btn" type="button" onClick={onUpload}><UploadCloud size={15}/>{t("Upload files", "رفع ملفات")}</button>}
      </div>
    </div>

    <section className="library-filter-panel">
      <div className="library-filter-heading">
        <div className="library-section-icon"><Layers3 size={17}/></div>
        <div>
          <div className="panel-title">{t("Browse your study structure", "تصفح الهيكل الدراسي")}</div>
          <div className="section-subtitle">{t("Choose a level, then a semester and a subject. Leave a filter on All to see more.", "اختر المستوى ثم الفصل الدراسي والمادة. اترك أي قائمة على «الكل» لعرض نطاق أوسع.")}</div>
        </div>
        <span className="pill">{files.length} {t("files", "ملف")}</span>
      </div>
      <div className="library-filter-grid">
        <label className="library-filter-field">
          <span>{t("Study level", "المستوى الدراسي")}</span>
          <select className="filter-select" value={selectedLevel} onChange={event => onLevelChange(event.target.value)}>
            <option value="">{t("All levels", "كل المستويات")}</option>
            {visibleLevels.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}
          </select>
        </label>
        <label className="library-filter-field">
          <span>{t("Semester", "الفصل الدراسي")}</span>
          <select className="filter-select" value={selectedTerm} onChange={event => onTermChange(event.target.value)} disabled={!visibleTerms.length}>
            <option value="">{t("All semesters", "كل الفصول")}</option>
            {visibleTerms.map(term => <option key={term.id} value={term.id}>{term.name}</option>)}
          </select>
        </label>
        <label className="library-filter-field">
          <span>{t("Subject", "المادة")}</span>
          <select className="filter-select" value={selectedSubject} onChange={event => onSubjectChange(event.target.value)} disabled={!visibleSubjects.length}>
            <option value="">{t("All subjects", "كل المواد")}</option>
            {visibleSubjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
        </label>
        <label className="library-filter-field">
          <span>{t("Content type", "نوع المحتوى")}</span>
          <select className="filter-select" value={fileKind} onChange={event => onFileKindChange(event.target.value)}>
            <option value="all">{t("All files", "كل الملفات")}</option>
            <option value="documents">{t("Documents & PDFs", "مستندات وملفات PDF")}</option>
            <option value="images">{t("Images", "الصور")}</option>
            <option value="audio">{t("Audio", "الصوتيات")}</option>
            <option value="video">{t("Videos", "الفيديو")}</option>
          </select>
        </label>
      </div>
      <div className="library-filter-footer">
        <div className="library-path">
          <BookOpen size={13}/>
          <span>{selectedLevel ? levels.find(item => item.id === selectedLevel)?.name : t("All levels", "كل المستويات")}</span>
          <span className="path-separator">/</span>
          <span>{selectedTerm ? terms.find(item => item.id === selectedTerm)?.name : t("All semesters", "كل الفصول")}</span>
          <span className="path-separator">/</span>
          <strong>{selectedSubject ? subjects.find(item => item.id === selectedSubject)?.name : t("All subjects", "كل المواد")}</strong>
        </div>
        <button className="text-link" type="button" onClick={() => { onLevelChange(""); onTermChange(""); onSubjectChange(""); onFileKindChange("all"); }}>{t("Clear filters", "مسح التصفية")}</button>
      </div>
    </section>

    {canManage && <details className="library-manager">
      <summary>
        <div className="library-section-icon"><Pencil size={16}/></div>
        <div className="library-manager-summary">
          <b>{t("Organize library", "تنظيم المكتبة")}</b>
          <span>{t("Manage your levels, semesters, and subjects in one simple place.", "تحكم في المستويات والفصول والمواد من مكان واحد.")}</span>
        </div>
        <span className="pill">{levels.length} · {terms.length} · {subjects.length}</span>
      </summary>
      <div className="library-manager-body">
        <div className="manager-modebar" role="tablist" aria-label={t("Library organization", "تنظيم المكتبة")}>
          <button type="button" role="tab" aria-selected={managerMode === "level"} className={managerMode === "level" ? "active" : ""} onClick={() => setManagerMode("level")}>{t("Levels", "المستويات")}</button>
          <button type="button" role="tab" aria-selected={managerMode === "term"} className={managerMode === "term" ? "active" : ""} onClick={() => setManagerMode("term")}>{t("Semesters", "الفصول")}</button>
          <button type="button" role="tab" aria-selected={managerMode === "subject"} className={managerMode === "subject" ? "active" : ""} onClick={() => setManagerMode("subject")}>{t("Subjects", "المواد")}</button>
        </div>

        {managerError && <div className="inline-error">{managerError}</div>}
        {managerSuccess && <div className="inline-success">{managerSuccess}</div>}

        {managerMode === "level" && <section className="manager-editor">
          <div className="manager-editor-heading"><span>01</span><div><b>{t("Study levels", "المستويات الدراسية")}</b><small>{t("Add a level or select one to rename it.", "أضف مستوى جديدًا أو اختر مستوى لتعديل اسمه.")}</small></div></div>
          <div className="manager-fields manager-fields-two">
            <label className="library-filter-field"><span>{t("Existing level", "مستوى موجود")}</span><select className="filter-select" value={manageLevelId} onChange={event => { setManageLevelId(event.target.value); setManageTermId(""); setManageSubjectId(""); }}><option value="">{t("Create a new level", "إنشاء مستوى جديد")}</option>{levels.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}</select></label>
            <label className="library-filter-field"><span>{t("Level name", "اسم المستوى")}</span><input className="field-input" value={levelDraft} onChange={event => setLevelDraft(event.target.value)} placeholder={t("e.g. First year", "مثال: المستوى الأول")} maxLength={80}/></label>
          </div>
          <div className="manager-footer"><small>{t("A level can be deleted only when it has no semesters.", "يمكن حذف المستوى فقط إذا لم تكن له فصول دراسية.")}</small><div className="library-manager-actions"><button className="primary-btn" type="button" disabled={managerBusy || !levelDraft.trim()} onClick={() => void saveLevel()}><Plus size={13}/>{manageLevelId ? t("Save changes", "حفظ التعديل") : t("Add level", "إضافة مستوى")}</button>{manageLevelId && <button className="danger-btn" type="button" disabled={managerBusy} onClick={() => void deleteLevel()}><Trash2 size={13}/></button>}</div></div>
        </section>}

        {managerMode === "term" && <section className="manager-editor">
          <div className="manager-editor-heading"><span>02</span><div><b>{t("Semesters", "الفصول الدراسية")}</b><small>{t("Choose the parent level, then add or edit a semester.", "اختر المستوى أولًا ثم أضف الفصل أو عدّله.")}</small></div></div>
          <div className="manager-fields manager-fields-three">
            <label className="library-filter-field"><span>{t("Study level", "المستوى الدراسي")}</span><select className="filter-select" value={manageLevelId} onChange={event => { setManageLevelId(event.target.value); setManageTermId(""); }}><option value="">{t("Select a level", "اختر المستوى")}</option>{levels.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}</select></label>
            <label className="library-filter-field"><span>{t("Existing semester", "فصل موجود")}</span><select className="filter-select" value={manageTermId} onChange={event => setManageTermId(event.target.value)} disabled={!manageLevelId}><option value="">{t("Create a new semester", "إنشاء فصل جديد")}</option>{termsForLevel.map(term => <option key={term.id} value={term.id}>{term.name}</option>)}</select></label>
            <label className="library-filter-field"><span>{t("Semester name", "اسم الفصل الدراسي")}</span><input className="field-input" value={termDraft} onChange={event => setTermDraft(event.target.value)} placeholder={t("e.g. First semester", "مثال: الفصل الدراسي الأول")} maxLength={80} disabled={!manageLevelId}/></label>
          </div>
          <div className="manager-footer"><small>{t("A semester can be deleted only after its subjects are moved.", "لا يمكن حذف الفصل إلا بعد نقل المواد المرتبطة به.")}</small><div className="library-manager-actions"><button className="primary-btn" type="button" disabled={managerBusy || !manageLevelId || !termDraft.trim()} onClick={() => void saveTerm()}><Plus size={13}/>{manageTermId ? t("Save changes", "حفظ التعديل") : t("Add semester", "إضافة فصل")}</button>{manageTermId && <button className="danger-btn" type="button" disabled={managerBusy} onClick={() => void deleteTerm()}><Trash2 size={13}/></button>}</div></div>
        </section>}

        {managerMode === "subject" && <section className="manager-editor">
          <div className="manager-editor-heading"><span>03</span><div><b>{t("Subjects", "المواد الدراسية")}</b><small>{t("Assign every subject to its semester. Existing subjects can be moved without recreating them.", "اربط كل مادة بفصلها الدراسي، ويمكنك نقل مادة موجودة دون إنشائها من جديد.")}</small></div></div>
          <div className="manager-fields manager-fields-two">
            <label className="library-filter-field"><span>{t("Semester", "الفصل الدراسي")}</span><select className="filter-select" value={subjectTermId} onChange={event => { setSubjectTermId(event.target.value); setManageSubjectId(""); }}><option value="">{t("Choose a semester", "اختر الفصل الدراسي")}</option><option value="__unassigned__">{t("Unassigned subjects", "مواد غير مصنفة")}</option>{terms.map(term => <option key={term.id} value={term.id}>{term.level_name} · {term.name}</option>)}</select></label>
            <label className="library-filter-field"><span>{t("Existing subject", "مادة موجودة")}</span><select className="filter-select" value={manageSubjectId} onChange={event => setManageSubjectId(event.target.value)} disabled={!subjectTermId}><option value="">{t("Create a new subject", "إنشاء مادة جديدة")}</option>{manageSubjectId && !subjectsForTerm.some(subject => subject.id === manageSubjectId) && (() => {const current = subjects.find(subject => subject.id === manageSubjectId); return current ? <option value={current.id}>{current.name} · {t("currently elsewhere", "موجودة في تصنيف آخر")}</option> : null;})()}{subjectsForTerm.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
            <label className="library-filter-field"><span>{t("Subject name", "اسم المادة")}</span><input className="field-input" value={subjectDraft} onChange={event => setSubjectDraft(event.target.value)} placeholder={t("e.g. Anatomy", "مثال: Anatomy")} maxLength={80}/></label>
            <label className="library-filter-field"><span>{t("Description (optional)", "الوصف (اختياري)")}</span><input className="field-input" value={subjectDescription} onChange={event => setSubjectDescription(event.target.value)} placeholder={t("Short subject description", "وصف مختصر للمادة")} maxLength={300}/></label>
          </div>
          <div className="manager-footer"><small>{t("Subjects with files or notes are protected from deletion.", "المواد التي تحتوي على ملفات أو ملاحظات محمية من الحذف.")}</small><div className="library-manager-actions"><button className="primary-btn" type="button" disabled={managerBusy || !subjectTermId || !subjectDraft.trim()} onClick={() => void saveSubject()}><Plus size={13}/>{manageSubjectId ? t("Save changes", "حفظ التعديل") : t("Add subject", "إضافة مادة")}</button>{manageSubjectId && <button className="danger-btn" type="button" disabled={managerBusy} onClick={() => void deleteSubject()}><Trash2 size={13}/></button>}</div></div>
        </section>}
      </div>
    </details>}

    <div className="library-results-heading">
      <div><b>{t("Library contents", "محتويات المكتبة")}</b><span>{t("All uploads stay together under the selected subject.", "كل الملفات المرفوعة تظهر معًا تحت المادة المحددة.")}</span></div>
      <span className="pill">{files.length} {t("items", "عنصر")}</span>
    </div>
    <section className="panel library-results">
      {files.length ? <div className="file-list">{visibleFiles.map(file => <div className="file-row" key={file.id}>
        <div className="file-type">{fileIcon(file.content_type)}</div>
        <div className="file-info">
          <div className="file-name">{file.file_name}</div>
          <div className="file-meta">{[file.level_name, file.term_name, file.subject_name, formatBytes(file.size_bytes), relativeDate(file.created_at, language)].filter(Boolean).join(" · ")}</div>
        </div>
        <button className="icon-btn" type="button" style={{ width: 33, height: 33 }} onClick={() => onOpenFile(file)} title={t("Open file", "فتح الملف")}><ArrowUpRight size={14}/></button>
        <button className="icon-btn" type="button" style={{ width: 33, height: 33 }} onClick={() => onDeleteFile(file.id)} title={t("Move to trash", "نقل إلى سلة المحذوفات")}><Trash2 size={14}/></button>
      </div>)}</div> : <div className="library-empty">
        <div className="empty-icon"><FolderOpen size={20}/></div>
        <b>{t("No files match these filters yet", "لا توجد ملفات مطابقة للتصفية الحالية")}</b>
        <p>{t("Upload multiple documents, images, audio recordings, or videos here. They will be grouped automatically by level, semester, and subject.", "ارفع عدة مستندات أو صور أو تسجيلات صوتية أو فيديوهات من هنا، وسيتم تنظيمها تلقائيًا حسب المستوى والفصل والمادة.")}</p>
        {canUpload && <button className="primary-btn" type="button" onClick={onUpload}><UploadCloud size={14}/>{t("Upload the first files", "ارفع أول الملفات")}</button>}
      </div>}
      {files.length > pageSize && <div className="library-pagination">
        <span>{t("Showing", "عرض")} {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, files.length)} {t("of", "من")} {files.length}</span>
        <div>
          <button className="secondary-btn" type="button" disabled={currentPage <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>{t("Previous", "السابق")}</button>
          <span>{currentPage} / {pageCount}</span>
          <button className="secondary-btn" type="button" disabled={currentPage >= pageCount} onClick={() => setPage(value => Math.min(pageCount, value + 1))}>{t("Next", "التالي")}</button>
        </div>
      </div>}
    </section>
  </div>;
}
