"use client";

import { useEffect, useMemo, useState } from "react";
import CustomSelect from "@/components/custom-select";
import {
  Archive, ArrowUpRight, AudioLines, BookOpen, ChevronRight, File, FileImage, FileText,
  Folder, FolderOpen, FolderPlus, Layers3, LayoutGrid, List as ListIcon, Pencil, Plus, RefreshCw,
  Info, Star, Trash2, UploadCloud, Video, X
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
  folder_id?: string | null; folder_name?: string | null; folder_path?: string | null; last_opened_at?: string;
  academic_type?: string; sha256?: string | null; duplicate_count?: number; is_favorite?: boolean;
  description?: string; tags?: string[]; can_edit?: boolean; can_delete?: boolean; can_upload?: boolean;
};
type FolderItem = {
  id: string; subject_id: string; parent_id: string | null; name: string;
  child_count?: number; file_count?: number;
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
  academicKind: string;
  favoritesOnly: boolean;
  recentOnly: boolean;
  controlMode: boolean;
  canManage: boolean;
  canEdit: boolean;
  canUpload: boolean;
  canUploadHere: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  onLevelChange: (id: string) => void;
  onTermChange: (id: string) => void;
  onSubjectChange: (id: string) => void;
  onFileKindChange: (kind: string) => void;
  onAcademicKindChange: (kind: string) => void;
  onToggleFavorite: (id: string, isFavorite: boolean) => void;
  onAcademicTypeChange: (id: string, academicType: string) => void;
  onUpload: (folderId?: string | null, folderLabel?: string, replaceFileId?: string | null, academicType?: string, subjectId?: string | null) => void;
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
  if (type.includes("zip") || type.includes("compressed")) return <Archive size={17}/>;
  if (type.includes("pdf") || type.includes("word") || type.includes("powerpoint")) return <FileText size={17}/>;
  return <File size={17}/>;
}

function relativeDate(value: string, language: "ar" | "en") {
  const date = new Date(value);
  return date.toLocaleDateString(language === "ar" ? "ar-EG" : "en-US", { day: "numeric", month: "short", year: "numeric" });
}

function fileCategory(file: FileItem) {
  const type = (file.content_type || "").toLowerCase();
  const name = (file.file_name || "").toLowerCase();
  if (type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|svg|tiff?)$/.test(name)) return "images";
  if (type.startsWith("audio/") || /\.(mp3|m4a|wav|ogg|aac|flac|wma)$/.test(name)) return "audio";
  if (type.startsWith("video/") || /\.(mp4|webm|mov|mkv|avi|m4v)$/.test(name)) return "video";
  if (type.includes("zip") || type.includes("compressed") || /\.(zip|rar|7z|tar|gz)$/.test(name)) return "archives";
  if (type.includes("word") || type.includes("document") || type.includes("spreadsheet") ||
      type.includes("excel") || type.includes("powerpoint") || type.startsWith("text/") ||
      /\.(docx?|xlsx?|pptx?|rtf|txt|odt|ods|odp|csv)$/.test(name)) return "documents";
  return "other";
}

function folderDisplayName(folderId: string, folders: FolderItem[]) {
  const names: string[] = [];
  const seen = new Set<string>();
  let current = folders.find(folder => folder.id === folderId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    names.unshift(current.name);
    current = current.parent_id ? folders.find(folder => folder.id === current?.parent_id) : undefined;
  }
  return names.join(" / ");
}

export default function LibraryWorkspace(props: Props) {
  const {
    language, t, levels, terms, subjects, files, selectedLevel, selectedTerm,
    selectedSubject, fileKind, academicKind, favoritesOnly, recentOnly, controlMode, canManage, canEdit, canUpload, canUploadHere, search, onSearchChange, onLevelChange, onTermChange,
    onSubjectChange, onFileKindChange, onAcademicKindChange, onToggleFavorite, onAcademicTypeChange,
    onUpload, onRefresh, onOpenFile, onDeleteFile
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
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name" | "largest">("newest");
  const [foldersLoading, setFoldersLoading] = useState(false);
  const [folderError, setFolderError] = useState("");
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [folderBusy, setFolderBusy] = useState(false);
  const [renamingFolderId, setRenamingFolderId] = useState("");
  const [renameDraft, setRenameDraft] = useState("");
  const [movingFileId, setMovingFileId] = useState("");
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [bulkFolderId, setBulkFolderId] = useState("__keep__");
  const [bulkAcademicType, setBulkAcademicType] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [detailsFile, setDetailsFile] = useState<FileItem | null>(null);
  const [detailsDescription, setDetailsDescription] = useState("");
  const [detailsTags, setDetailsTags] = useState("");
  const [detailsSaving, setDetailsSaving] = useState(false);
  const [versionHistory, setVersionHistory] = useState<{id:string;version_number:number;file_name:string;content_type:string;size_bytes:string|number;created_at:string}[]>([]);
  const [currentVersion, setCurrentVersion] = useState(1);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState("");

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

  useEffect(() => {
    setActiveFolderId(null);
    setFolders([]);
    setFolderError("");
    if (!selectedSubject) return;
    let active = true;
    setFoldersLoading(true);
    fetch("/api/folders?subjectId=" + encodeURIComponent(selectedSubject), { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not load subject folders.");
        if (active) {
          const nextFolders: FolderItem[] = data.folders || [];
          setFolders(nextFolders);
          try {
            const savedFolder = localStorage.getItem("ig-study-folder-" + selectedSubject);
            if (savedFolder && nextFolders.some(folder => folder.id === savedFolder)) setActiveFolderId(savedFolder);
          } catch {}
        }
      })
      .catch(error => {
        if (active) setFolderError(error instanceof Error ? error.message : "Could not load subject folders.");
      })
      .finally(() => { if (active) setFoldersLoading(false); });
    return () => { active = false; };
  }, [selectedSubject]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ig-study-library-view");
      if (saved === "grid" || saved === "list") setViewMode(saved);
    } catch {}
  }, []);

  function chooseFolder(folderId: string | null) {
    setActiveFolderId(folderId);
    if (!selectedSubject) return;
    try {
      const key = "ig-study-folder-" + selectedSubject;
      if (folderId) localStorage.setItem(key, folderId);
      else localStorage.removeItem(key);
    } catch {}
  }

  function changeViewMode(mode: "grid" | "list") {
    setViewMode(mode);
    try { localStorage.setItem("ig-study-library-view", mode); } catch {}
  }

  const folderPath = useMemo(() => {
    const path: FolderItem[] = [];
    const seen = new Set<string>();
    let current = folders.find(folder => folder.id === activeFolderId);
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      path.unshift(current);
      current = current.parent_id ? folders.find(folder => folder.id === current?.parent_id) : undefined;
    }
    return path;
  }, [folders, activeFolderId]);

  const childFolders = useMemo(
    () => folders.filter(folder => folder.parent_id === activeFolderId),
    [folders, activeFolderId]
  );
  const filesInFolder = useMemo(
    () => controlMode ? files : (favoritesOnly || recentOnly) ? files : selectedSubject ? files.filter(file => (file.folder_id || null) === activeFolderId) : files,
    [files, selectedSubject, activeFolderId, favoritesOnly, recentOnly, controlMode]
  );
  const categoryTabs = [
    { value: "all", label: t("All", "الكل"), count: filesInFolder.length },
    { value: "pdf", label: "PDF", count: filesInFolder.filter(file => fileCategory(file) === "pdf").length },
    { value: "documents", label: t("Documents", "مستندات"), count: filesInFolder.filter(file => fileCategory(file) === "documents").length },
    { value: "images", label: t("Images", "صور"), count: filesInFolder.filter(file => fileCategory(file) === "images").length },
    { value: "audio", label: t("Audio", "صوتيات"), count: filesInFolder.filter(file => fileCategory(file) === "audio").length },
    { value: "video", label: t("Video", "فيديو"), count: filesInFolder.filter(file => fileCategory(file) === "video").length },
    { value: "archives", label: t("Archives", "مضغوطات"), count: filesInFolder.filter(file => fileCategory(file) === "archives").length },
    { value: "other", label: t("Other", "أخرى"), count: filesInFolder.filter(file => fileCategory(file) === "other").length }
  ].filter(tab => tab.value === "all" || tab.count > 0);
  const baseFileSet = useMemo(
    () => fileKind === "all" ? filesInFolder : filesInFolder.filter(file => fileCategory(file) === fileKind),
    [filesInFolder, fileKind]
  );
  const academicOptions = [
    { value: "lecture", label: t("Lectures", "محاضرات") },
    { value: "summary", label: t("Summaries", "ملخصات") },
    { value: "section", label: t("Practical / Sections", "عملي وسكاشن") },
    { value: "exam", label: t("Exams", "امتحانات") },
    { value: "assignment", label: t("Assignments", "تكليفات") },
    { value: "reference", label: t("References", "مراجع") },
    { value: "other", label: t("Other", "أخرى") }
  ];
  const academicTabs = [
    { value: "all", label: t("All study content", "كل المحتوى"), count: baseFileSet.length },
    ...academicOptions.map(option => ({ ...option, count: baseFileSet.filter(file => (file.academic_type || "other") === option.value).length }))
  ].filter(tab => tab.value === "all" || tab.count > 0);
  const visibleFileSet = useMemo(
    () => academicKind === "all" ? baseFileSet : baseFileSet.filter(file => (file.academic_type || "other") === academicKind),
    [baseFileSet, academicKind]
  );

  useEffect(() => {
    if (fileKind !== "all" && !filesInFolder.some(file => fileCategory(file) === fileKind)) onFileKindChange("all");
    if (academicKind !== "all" && !baseFileSet.some(file => (file.academic_type || "other") === academicKind)) onAcademicKindChange("all");
  }, [fileKind, filesInFolder, onFileKindChange, academicKind, baseFileSet, onAcademicKindChange]);

  useEffect(() => { setSelectedFileIds([]); setBulkFolderId("__keep__"); setBulkAcademicType(""); }, [selectedSubject, activeFolderId, fileKind, academicKind, favoritesOnly]);
  const orderedFileSet = useMemo(() => {
    const copy = [...visibleFileSet];
    copy.sort((a, b) => {
      if (sortBy === "name") return a.file_name.localeCompare(b.file_name, language === "ar" ? "ar" : "en", { numeric: true, sensitivity: "base" });
      if (sortBy === "largest") return Number(b.size_bytes || 0) - Number(a.size_bytes || 0);
      const dateA = new Date(a.created_at).getTime() || 0;
      const dateB = new Date(b.created_at).getTime() || 0;
      return sortBy === "oldest" ? dateA - dateB : dateB - dateA;
    });
    return copy;
  }, [visibleFileSet, sortBy, language]);
  const pageSize = 30;
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(orderedFileSet.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleFiles = useMemo(
    () => orderedFileSet.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [orderedFileSet, currentPage]
  );

  useEffect(() => {
    setPage(1);
  }, [files, selectedSubject, activeFolderId, fileKind, academicKind, favoritesOnly, recentOnly, search, sortBy]);

  async function refreshFolders() {
    if (!selectedSubject) return;
    const response = await fetch("/api/folders?subjectId=" + encodeURIComponent(selectedSubject), { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Could not refresh folders.");
    setFolders(data.folders || []);
  }

  async function createFolder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSubject || !newFolderName.trim()) return;
    setFolderBusy(true);
    setFolderError("");
    try {
      const response = await fetch("/api/folders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId: selectedSubject, parentId: activeFolderId, name: newFolderName.trim() })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not create folder.");
      setNewFolderName("");
      await refreshFolders();
    } catch (error) {
      setFolderError(error instanceof Error ? error.message : "Could not create folder.");
    } finally { setFolderBusy(false); }
  }

  async function renameFolder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSubject || !renamingFolderId || !renameDraft.trim()) return;
    setFolderBusy(true);
    setFolderError("");
    try {
      const response = await fetch("/api/folders", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId: selectedSubject, id: renamingFolderId, name: renameDraft.trim() })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not rename folder.");
      setRenamingFolderId("");
      setRenameDraft("");
      await refreshFolders();
    } catch (error) {
      setFolderError(error instanceof Error ? error.message : "Could not rename folder.");
    } finally { setFolderBusy(false); }
  }

  async function deleteFolder(folder: FolderItem) {
    if (!selectedSubject) return;
    if (!window.confirm(t("Delete this empty folder?", "حذف هذا المجلد الفارغ؟"))) return;
    setFolderBusy(true);
    setFolderError("");
    try {
      const response = await fetch("/api/folders", {
        method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId: selectedSubject, id: folder.id })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not delete folder.");
      if (activeFolderId === folder.id) chooseFolder(folder.parent_id);
      await refreshFolders();
    } catch (error) {
      setFolderError(error instanceof Error ? error.message : "Could not delete folder.");
    } finally { setFolderBusy(false); }
  }

  async function moveFile(fileId: string, folderId: string) {
    if (!selectedSubject) return;
    setMovingFileId(fileId);
    setFolderError("");
    try {
      const response = await fetch("/api/files", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: fileId, subjectId: selectedSubject, folderId: folderId || null })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not move file.");
      await Promise.all([refreshFolders(), onRefresh()]);
    } catch (error) {
      setFolderError(error instanceof Error ? error.message : "Could not move file.");
    } finally { setMovingFileId(""); }
  }

  async function bulkOrganize() {
    if (!selectedSubject || !selectedFileIds.length) return;
    if (selectedFileIds.length > 100) {
      setFolderError(t("Select up to 100 files at a time.", "حدد 100 ملف كحد أقصى في المرة الواحدة."));
      return;
    }
    setBulkBusy(true);
    setFolderError("");
    try {
      const body: Record<string, unknown> = { subjectId: selectedSubject, fileIds: selectedFileIds };
      if (bulkFolderId !== "__keep__") body.folderId = bulkFolderId || null;
      if (bulkAcademicType) body.academicType = bulkAcademicType;
      const response = await fetch("/api/files", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not organize selected files.");
      setSelectedFileIds([]);
      setBulkFolderId("__keep__");
      setBulkAcademicType("");
      await Promise.all([refreshFolders(), onRefresh()]);
    } catch (error) {
      setFolderError(error instanceof Error ? error.message : "Could not organize selected files.");
    } finally { setBulkBusy(false); }
  }

  function toggleSelectedFile(fileId: string, checked: boolean) {
    setSelectedFileIds(current => checked
      ? current.length >= 100 || current.includes(fileId) ? current : [...current, fileId]
      : current.filter(id => id !== fileId));
  }

  function preview(file: FileItem) {
    const type = (file.content_type || "").toLowerCase();
    if (type === "application/pdf" || type.startsWith("image/") || type.startsWith("audio/") || type.startsWith("video/")) {
      setPreviewFile(file);
    } else {
      onOpenFile(file);
    }
  }

  async function createStarterFolders() {
    if (!selectedSubject || activeFolderId) return;
    const starterNames = language === "ar"
      ? ["محاضرات", "ملخصات", "سكاشن", "امتحانات", "مراجع"]
      : ["Lectures", "Summaries", "Practical", "Exams", "References"];
    setFolderBusy(true);
    setFolderError("");
    try {
      const existing = new Set(folders.filter(folder => !folder.parent_id).map(folder => folder.name.trim().toLocaleLowerCase()));
      for (const name of starterNames) {
        if (existing.has(name.toLocaleLowerCase())) continue;
        const response = await fetch("/api/folders", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subjectId: selectedSubject, parentId: null, name })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok && response.status !== 409) throw new Error(data.error || "Could not create starter folders.");
      }
      await refreshFolders();
    } catch (error) {
      setFolderError(error instanceof Error ? error.message : "Could not create starter folders.");
    } finally { setFolderBusy(false); }
  }

  async function openDetails(file: FileItem) {
    setDetailsFile(file);
    setDetailsDescription(file.description || "");
    setDetailsTags((file.tags || []).join(", "));
    setVersionHistory([]);
    setVersionsError("");
    setCurrentVersion(1);
    setVersionsLoading(true);
    try {
      const response = await fetch("/api/files/versions?fileId=" + encodeURIComponent(file.id), { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not load version history.");
      setVersionHistory(data.versions || []);
      setCurrentVersion(Number(data.currentVersion || 1));
    } catch (error) {
      setVersionsError(error instanceof Error ? error.message : "Could not load version history.");
    } finally { setVersionsLoading(false); }
  }

  async function saveDetails(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detailsFile) return;
    setDetailsSaving(true);
    setVersionsError("");
    try {
      const response = await fetch("/api/files", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: detailsFile.id, subjectId: detailsFile.subject_id,
          description: detailsDescription,
          tags: detailsTags.split(",").map(tag => tag.trim()).filter(Boolean).slice(0, 20)
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save file details.");
      setDetailsFile({ ...detailsFile, description: detailsDescription, tags: detailsTags.split(",").map(tag => tag.trim()).filter(Boolean).slice(0,20) });
      await onRefresh();
    } catch (error) {
      setVersionsError(error instanceof Error ? error.message : "Could not save file details.");
    } finally { setDetailsSaving(false); }
  }

  function replaceCurrentFile() {
    if (!detailsFile) return;
    const subjectName = subjects.find(subject => subject.id === detailsFile.subject_id)?.name || detailsFile.subject_name;
    const folderLabel = [subjectName, detailsFile.folder_path || ""].filter(Boolean).join(" / ");
    onUpload(detailsFile.folder_id || null, folderLabel, detailsFile.id, detailsFile.academic_type || "other", detailsFile.subject_id);
    setDetailsFile(null);
  }

  function uploadToCurrentFolder() {
    const subjectName = subjects.find(subject => subject.id === selectedSubject)?.name || "";
    const folderLabel = [subjectName, ...folderPath.map(folder => folder.name)].filter(Boolean).join(" / ");
    onUpload(activeFolderId, folderLabel);
  }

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
  const directorySubjects = visibleSubjects.filter(subject =>
    !search.trim() || subject.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  );

  return <div className="library-workspace">
    <div className="page-heading">
      <div>
        <div className="eyebrow">{controlMode ? t("Workspace management", "إدارة مساحة العمل") : t("The collection", "المكتبة الأكاديمية")}</div>
        <h1 className="page-title">{controlMode ? t("Control panel", "لوحة التحكم") : favoritesOnly ? t("Favorites", "المفضلة") : recentOnly ? t("Recently opened", "الملفات الأخيرة") : t("My Library", "مكتبتي")}</h1>
        <p className="page-description">{controlMode ? t("Manage study structure, folders, and file organization separately from the library.", "تحكم في الهيكل الدراسي والمجلدات وتنظيم الملفات بعيدًا عن المكتبة.") : favoritesOnly ? t("Your saved study files, all in one place.", "الملفات الدراسية التي حفظتها في مكان واحد.") : recentOnly ? t("Quickly return to the material you opened recently.", "ارجع بسرعة للملفات اللي فتحتها مؤخرًا.") : t("Everything in one library, organized by level, semester, and subject.", "كل ملفاتك في مكتبة واحدة، مرتبة حسب المستوى والفصل الدراسي والمادة.")}</p>
      </div>
      <div className="library-heading-actions">
        <button className="secondary-btn" type="button" onClick={() => void onRefresh()}><RefreshCw size={14}/>{t("Refresh", "تحديث")}</button>
      </div>
    </div>

    {controlMode && <section className="panel control-subject-picker"><label className="library-filter-field"><span>{t("Choose subject to manage folders and uploads", "اختر المادة لإدارة مجلداتها ورفع الملفات")}</span><CustomSelect className="filter-select" value={selectedSubject} onChange={onSubjectChange} placeholder={t("Select a subject", "اختر المادة")} ariaLabel={t("Choose subject", "اختر المادة")} searchable options={[{value:"",label:t("Select a subject", "اختر المادة")},...subjects.map(subject=>({value:subject.id,label:subject.name,group:subject.term_name||undefined,meta:subject.level_name||undefined}))]}/></label></section>}

    {!controlMode && !favoritesOnly && !recentOnly && <section className="library-explorer">
      <div className="library-explorer-top">
        <div className="library-explorer-title"><span className="library-explorer-mark"><Layers3 size={18}/></span><div><span className="library-explorer-kicker">{t("YOUR STUDY SPACE", "مساحة دراستك")}</span><h2>{t("Explore your library", "استكشف مكتبتك")}</h2><p>{t("Move through your study levels, semesters and subjects.", "تنقّل بين المستويات والفصول والمواد بسهولة.")}</p></div></div>
        <div className="library-explorer-search"><input value={search} onChange={event=>onSearchChange(event.target.value)} placeholder={t("Search subjects and files…","ابحث عن مادة أو ملف…")} aria-label={t("Search library","البحث في المكتبة")}/><span><BookOpen size={15}/></span></div>
      </div>
      <div className="library-explorer-section"><div className="library-explorer-label"><span className="library-step">01</span><div><b>{t("Study level","المستوى الدراسي")}</b><small>{t("Choose your level","اختر المستوى")}</small></div></div>
        <div className="library-choice-row"><button type="button" className={selectedLevel===""?"library-choice active":"library-choice"} onClick={()=>{onLevelChange("");onTermChange("");onSubjectChange("");}}><span>{t("All levels","كل المستويات")}</span><small>{levels.length}</small></button>
        {levels.map(level=><button type="button" key={level.id} className={selectedLevel===level.id?"library-choice active":"library-choice"} onClick={()=>{onLevelChange(level.id);onTermChange("");onSubjectChange("");}}><span>{level.name}</span><small>{Number(level.term_count||0)} {t("terms","فصول")}</small></button>)}</div>
      </div>
      <div className="library-explorer-section library-explorer-section-muted"><div className="library-explorer-label"><span className="library-step step-violet">02</span><div><b>{t("Semester","الفصل الدراسي")}</b><small>{t("Narrow your study period","حدد الفصل الدراسي")}</small></div></div>
        <div className="library-choice-row library-term-row"><button type="button" className={selectedTerm===""?"library-choice active":"library-choice"} onClick={()=>{onTermChange("");onSubjectChange("");}}><span>{t("All semesters","كل الفصول")}</span></button>
        {visibleTerms.map(term=><button type="button" key={term.id} className={selectedTerm===term.id?"library-choice active term-choice":"library-choice term-choice"} onClick={()=>{if(term.level_id&&term.level_id!==selectedLevel)onLevelChange(term.level_id);onTermChange(term.id);onSubjectChange("");}}><span>{term.name}</span><small>{Number(term.subject_count||0)} {t("subjects","مواد")}</small></button>)}
        {!visibleTerms.length&&<span className="library-explorer-empty">{t("Choose a level to see its semesters.","اختر مستوى لعرض فصوله الدراسية.")}</span>}</div>
      </div>
      <div className="library-explorer-subjects"><div className="library-explorer-label"><span className="library-step step-amber">03</span><div><b>{t("Subjects","المواد الدراسية")}</b><small>{t("Open a subject to view its files","افتح المادة لعرض ملفاتها")}</small></div><span className="library-explorer-count">{directorySubjects.length} {t("subjects","مواد")}</span></div>
        <div className="library-subject-grid"><button type="button" className={selectedSubject===""?"library-subject-tile selected":"library-subject-tile"} onClick={()=>onSubjectChange("")}><span className="library-subject-symbol all-symbol"><Layers3 size={18}/></span><span className="library-subject-name">{t("All subjects","كل المواد")}</span><small>{t("Browse everything","عرض كل المواد")}</small><span className="library-subject-count">{directorySubjects.reduce((sum,item)=>sum+Number(item.file_count||0),0)} {t("files","ملف")}</span></button>
        {directorySubjects.map((subject,index)=>{const accent=subject.color||["#6c9df5","#36b99a","#b08be8","#e4a64d","#e27f9a"][index%5];return <button type="button" key={subject.id} className={selectedSubject===subject.id?"library-subject-tile selected":"library-subject-tile"} onClick={()=>{onLevelChange(subject.level_id||"");onTermChange(subject.term_id||"");onSubjectChange(subject.id);}} style={{borderInlineStart:"3px solid "+accent}}><span className="library-subject-symbol" style={{color:accent}}><BookOpen size={18}/></span><span className="library-subject-name">{subject.name}</span><small>{[subject.level_name,subject.term_name].filter(Boolean).join(" · ")||t("Unassigned","غير مصنفة")}</small><span className="library-subject-count">{Number(subject.file_count||0)} {t("files","ملف")}</span></button>})}</div>
        {!directorySubjects.length&&<div className="library-explorer-empty">{t("No subjects match your search.","مفيش مواد مطابقة للبحث.")}</div>}
      </div>
      <div className="library-explorer-bottom"><div className="library-active-path"><BookOpen size={13}/><span>{selectedLevel?levels.find(item=>item.id===selectedLevel)?.name:t("All levels","كل المستويات")}</span><ChevronRight size={12}/><span>{selectedTerm?terms.find(item=>item.id===selectedTerm)?.name:t("All semesters","كل الفصول")}</span><ChevronRight size={12}/><b>{selectedSubject?subjects.find(item=>item.id===selectedSubject)?.name:t("All subjects","كل المواد")}</b></div><button className="library-clear-button" type="button" onClick={()=>{onLevelChange("");onTermChange("");onSubjectChange("");onFileKindChange("all");onAcademicKindChange("all");onSearchChange("");}}>{t("Reset","إعادة ضبط")} <X size={13}/></button></div>
    </section>}
    {!controlMode && (favoritesOnly||recentOnly) && <section className="library-filter-panel"><div className="library-filter-heading"><div className="library-filter-copy"><div className="panel-title">{favoritesOnly?t("Your saved files","ملفاتك المحفوظة"):t("Your recent activity","نشاطك الأخير")}</div><div className="section-subtitle">{t("Filter your files by format and study type.","صفّ ملفاتك حسب النوع والمحتوى الدراسي.")}</div></div><span className="pill">{filesInFolder.length} {t("files","ملف")}</span></div><div className="library-filter-controls"><label className="library-filter-field"><span>{t("File format","نوع الملف")}</span><CustomSelect className="filter-select" value={fileKind} onChange={onFileKindChange} options={categoryTabs.map(tab=>({value:tab.value,label:tab.label,meta:String(tab.count)}))}/></label><label className="library-filter-field"><span>{t("Study content","المحتوى الدراسي")}</span><CustomSelect className="filter-select" value={academicKind} onChange={onAcademicKindChange} options={academicTabs.map(tab=>({value:tab.value,label:tab.label,meta:String(tab.count)}))}/></label></div></section>}



    {controlMode && canManage && !favoritesOnly && !recentOnly && <details className="library-manager">
      <summary>
        <div className="library-section-icon"><Pencil size={16}/></div>
        <div className="library-manager-summary">
          <b>{t("Organize library", "تنظيم المكتبة")}</b>
          <span>{t("One place to update your levels, semesters, and subjects.", "مكان واحد لتعديل المستويات والفصول والمواد.")}</span>
        </div>
        <div className="library-manager-stats">
          <span><b>{levels.length}</b><small>{t("Levels", "مستويات")}</small></span>
          <span><b>{terms.length}</b><small>{t("Semesters", "فصول")}</small></span>
          <span><b>{subjects.length}</b><small>{t("Subjects", "مواد")}</small></span>
        </div>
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
            <label className="library-filter-field"><span>{t("Existing level", "مستوى موجود")}</span><CustomSelect className="filter-select" value={manageLevelId} onChange={value => { setManageLevelId(value); setManageTermId(""); setManageSubjectId(""); }} placeholder={t("Create a new level", "إنشاء مستوى جديد")} options={[{value:"",label:t("Create a new level", "إنشاء مستوى جديد")},...levels.map(level=>({value:level.id,label:level.name}))]}/></label>
            <label className="library-filter-field"><span>{t("Level name", "اسم المستوى")}</span><input className="field-input" value={levelDraft} onChange={event => setLevelDraft(event.target.value)} placeholder={t("e.g. First year", "مثال: المستوى الأول")} maxLength={80}/></label>
          </div>
          <div className="manager-footer"><small>{t("A level can be deleted only when it has no semesters.", "يمكن حذف المستوى فقط إذا لم تكن له فصول دراسية.")}</small><div className="library-manager-actions"><button className="primary-btn" type="button" disabled={managerBusy || !levelDraft.trim()} onClick={() => void saveLevel()}><Plus size={13}/>{manageLevelId ? t("Save changes", "حفظ التعديل") : t("Add level", "إضافة مستوى")}</button>{manageLevelId && <button className="danger-btn" type="button" disabled={managerBusy} onClick={() => void deleteLevel()}><Trash2 size={13}/></button>}</div></div>
        </section>}

        {managerMode === "term" && <section className="manager-editor">
          <div className="manager-editor-heading"><span>02</span><div><b>{t("Semesters", "الفصول الدراسية")}</b><small>{t("Choose the parent level, then add or edit a semester.", "اختر المستوى أولًا ثم أضف الفصل أو عدّله.")}</small></div></div>
          <div className="manager-fields manager-fields-three">
            <label className="library-filter-field"><span>{t("Study level", "المستوى الدراسي")}</span><CustomSelect className="filter-select" value={manageLevelId} onChange={value => { setManageLevelId(value); setManageTermId(""); }} placeholder={t("Select a level", "اختر المستوى")} options={[{value:"",label:t("Select a level", "اختر المستوى")},...levels.map(level=>({value:level.id,label:level.name}))]}/></label>
            <label className="library-filter-field"><span>{t("Existing semester", "فصل موجود")}</span><CustomSelect className="filter-select" value={manageTermId} onChange={setManageTermId} disabled={!manageLevelId} placeholder={t("Create a new semester", "إنشاء فصل جديد")} options={[{value:"",label:t("Create a new semester", "إنشاء فصل جديد")},...termsForLevel.map(term=>({value:term.id,label:term.name}))]}/></label>
            <label className="library-filter-field"><span>{t("Semester name", "اسم الفصل الدراسي")}</span><input className="field-input" value={termDraft} onChange={event => setTermDraft(event.target.value)} placeholder={t("e.g. First semester", "مثال: الفصل الدراسي الأول")} maxLength={80} disabled={!manageLevelId}/></label>
          </div>
          <div className="manager-footer"><small>{t("A semester can be deleted only after its subjects are moved.", "لا يمكن حذف الفصل إلا بعد نقل المواد المرتبطة به.")}</small><div className="library-manager-actions"><button className="primary-btn" type="button" disabled={managerBusy || !manageLevelId || !termDraft.trim()} onClick={() => void saveTerm()}><Plus size={13}/>{manageTermId ? t("Save changes", "حفظ التعديل") : t("Add semester", "إضافة فصل")}</button>{manageTermId && <button className="danger-btn" type="button" disabled={managerBusy} onClick={() => void deleteTerm()}><Trash2 size={13}/></button>}</div></div>
        </section>}

        {managerMode === "subject" && <section className="manager-editor">
          <div className="manager-editor-heading"><span>03</span><div><b>{t("Subjects", "المواد الدراسية")}</b><small>{t("Assign every subject to its semester. Existing subjects can be moved without recreating them.", "اربط كل مادة بفصلها الدراسي، ويمكنك نقل مادة موجودة دون إنشائها من جديد.")}</small></div></div>
          <div className="manager-fields manager-fields-two">
            <label className="library-filter-field"><span>{t("Semester", "الفصل الدراسي")}</span><CustomSelect className="filter-select" value={subjectTermId} onChange={value => { setSubjectTermId(value); setManageSubjectId(""); }} placeholder={t("Choose a semester", "اختر الفصل الدراسي")} options={[{value:"",label:t("Choose a semester", "اختر الفصل الدراسي")},{value:"__unassigned__",label:t("Unassigned subjects", "مواد غير مصنفة")},...terms.map(term=>({value:term.id,label:term.name,group:term.level_name}))]}/></label>
            <label className="library-filter-field"><span>{t("Existing subject", "مادة موجودة")}</span><CustomSelect className="filter-select" value={manageSubjectId} onChange={setManageSubjectId} disabled={!subjectTermId} placeholder={t("Create a new subject", "إنشاء مادة جديدة")} options={[
              {value:"",label:t("Create a new subject", "إنشاء مادة جديدة")},
              ...(manageSubjectId && !subjectsForTerm.some(subject=>subject.id===manageSubjectId) && subjects.some(subject=>subject.id===manageSubjectId) ? [{value:manageSubjectId,label:subjects.find(subject=>subject.id===manageSubjectId)!.name,meta:t("Currently elsewhere","موجودة في تصنيف آخر")}] : []),
              ...subjectsForTerm.map(subject=>({value:subject.id,label:subject.name}))
            ]}/></label>
            <label className="library-filter-field"><span>{t("Subject name", "اسم المادة")}</span><input className="field-input" value={subjectDraft} onChange={event => setSubjectDraft(event.target.value)} placeholder={t("e.g. Anatomy", "مثال: Anatomy")} maxLength={80}/></label>
            <label className="library-filter-field"><span>{t("Description (optional)", "الوصف (اختياري)")}</span><input className="field-input" value={subjectDescription} onChange={event => setSubjectDescription(event.target.value)} placeholder={t("Short subject description", "وصف مختصر للمادة")} maxLength={300}/></label>
          </div>
          <div className="manager-footer"><small>{t("Subjects with files or notes are protected from deletion.", "المواد التي تحتوي على ملفات أو ملاحظات محمية من الحذف.")}</small><div className="library-manager-actions"><button className="primary-btn" type="button" disabled={managerBusy || !subjectTermId || !subjectDraft.trim()} onClick={() => void saveSubject()}><Plus size={13}/>{manageSubjectId ? t("Save changes", "حفظ التعديل") : t("Add subject", "إضافة مادة")}</button>{manageSubjectId && <button className="danger-btn" type="button" disabled={managerBusy} onClick={() => void deleteSubject()}><Trash2 size={13}/></button>}</div></div>
        </section>}
      </div>
    </details>}

    {controlMode && canUpload && <section className="panel control-upload-panel"><div><b>{t("Upload study files", "رفع الملفات الدراسية")}</b><p className="section-subtitle">{t("Uploads are managed here, not from the browsing library.", "إدارة الرفع من هنا فقط، وليس من مكتبة العرض.")}</p></div><button className="primary-btn" type="button" disabled={!selectedSubject || !canUploadHere} onClick={() => onUpload(null, subjects.find(subject => subject.id === selectedSubject)?.name || "", null, "other", selectedSubject || null)}><UploadCloud size={15}/>{t("Upload to selected subject", "رفع إلى المادة المحددة")}</button></section>}
    {selectedSubject && !favoritesOnly && !recentOnly && <section className="library-folder-strip">
      <div className="library-folder-strip-main">
        <div className="library-folder-strip-title"><Folder size={15}/><b>{t("Folders", "التقسيمات")}</b><span>{folders.length}</span></div>
        <nav className="library-folder-path" aria-label={t("Folder path", "مسار المجلد")}>
          <button type="button" className={!activeFolderId ? "current" : ""} onClick={() => chooseFolder(null)}>{t("Main", "الرئيسي")}</button>
          {folderPath.map(folder => <span key={folder.id}><ChevronRight size={11}/><button type="button" className={folder.id === activeFolderId ? "current" : ""} onClick={() => chooseFolder(folder.id)}>{folder.name}</button></span>)}
        </nav>
      </div>
      {controlMode && canEdit && <details className="library-folder-add">
        <summary><FolderPlus size={14}/>{t("New folder", "مجلد جديد")}</summary>
        <form className="folder-create-row" onSubmit={createFolder}>
          <input className="field-input" value={newFolderName} onChange={event => setNewFolderName(event.target.value)} placeholder={t("Folder name", "اسم المجلد")} maxLength={100}/>
          <button className="primary-btn" type="submit" disabled={folderBusy || !newFolderName.trim()}><Plus size={13}/>{t("Add", "إضافة")}</button>
          {!activeFolderId && folders.length === 0 && <button className="secondary-btn" type="button" disabled={folderBusy} onClick={() => void createStarterFolders()}>{t("Study template", "تقسيمات جاهزة")}</button>}
        </form>
      </details>}
      {folderError && <div className="inline-error">{folderError}</div>}
      {foldersLoading ? <span className="library-folder-loading">{t("Loading folders…", "جارٍ تحميل المجلدات…")}</span> :
        childFolders.length > 0 ? <div className="library-folder-chips">{childFolders.map(folder => <div className="library-folder-chip" key={folder.id}>
          <button type="button" className={activeFolderId===folder.id ? "active" : ""} onClick={() => chooseFolder(folder.id)}>
            <FolderOpen size={15}/><b>{folder.name}</b><small>{Number(folder.file_count||0)}</small><ChevronRight size={12}/>
          </button>
          {controlMode && canEdit && <div className="library-folder-chip-actions">
            <button type="button" className="icon-btn" title={t("Rename", "إعادة تسمية")} onClick={() => {setRenamingFolderId(folder.id);setRenameDraft(folder.name);}}><Pencil size={12}/></button>
            <button type="button" className="icon-btn" title={t("Delete empty folder", "حذف المجلد الفارغ")} onClick={() => void deleteFolder(folder)}><Trash2 size={12}/></button>
          </div>}
          {controlMode && renamingFolderId===folder.id && <form className="folder-rename-row" onSubmit={renameFolder}>
            <input className="field-input" value={renameDraft} onChange={event=>setRenameDraft(event.target.value)} maxLength={100} autoFocus/>
            <button className="icon-btn" type="submit" disabled={folderBusy||!renameDraft.trim()} title={t("Save","حفظ")}><Plus size={13}/></button>
            <button className="icon-btn" type="button" onClick={()=>setRenamingFolderId("")} title={t("Cancel","إلغاء")}><X size={13}/></button>
          </form>}
        </div>)}</div> :
        <span className="library-folder-empty">{controlMode ? t("No folders yet — add one only if you need it.", "مفيش مجلدات حاليًا — أضف مجلدًا عند الحاجة فقط.") : t("No subfolders in this location.", "لا توجد مجلدات فرعية في المكان ده.")}</span>}
    </section>}

    <div className="library-results-heading">
      <div><b>{controlMode ? t("Manage subject files", "إدارة ملفات المادة") : favoritesOnly ? t("Saved files", "الملفات المحفوظة") : recentOnly ? t("Recently opened files", "الملفات المفتوحة مؤخرًا") : t("Library contents", "محتويات المكتبة")}</b><span>{favoritesOnly ? t("Personal favorites", "مفضلاتك الشخصية") : recentOnly ? t("Your last opened study files", "آخر ملفات فتحتها") : selectedSubject ? (folderPath.length ? folderPath.map(folder => folder.name).join(" / ") : t("Subject root", "جذر المادة")) : t("All subjects", "كل المواد")}</span></div>
      <div className="library-results-tools">
        <span className="pill">{orderedFileSet.length} {t("items", "عنصر")}</span>
        <CustomSelect className="filter-select library-sort-select" ariaLabel={t("Sort files", "ترتيب الملفات")} value={sortBy} onChange={value => setSortBy(value as typeof sortBy)} options={[{value:"newest",label:t("Newest first","الأحدث أولًا")},{value:"oldest",label:t("Oldest first","الأقدم أولًا")},{value:"name",label:t("Name A–Z","الاسم أبجديًا")},{value:"largest",label:t("Largest first","الأكبر حجمًا")}]}/>
        {!controlMode && <div className="library-view-switch" role="group" aria-label={t("File layout", "طريقة عرض الملفات")}>
          <button type="button" className={viewMode==="grid"?"active":""} aria-pressed={viewMode==="grid"} title={t("Grid view","عرض شبكي")} onClick={()=>changeViewMode("grid")}><LayoutGrid size={14}/></button>
          <button type="button" className={viewMode==="list"?"active":""} aria-pressed={viewMode==="list"} title={t("List view","عرض قائمة")} onClick={()=>changeViewMode("list")}><ListIcon size={14}/></button>
        </div>}
      </div>
    </div>

    <section className="panel library-results">
      {controlMode && canEdit && selectedSubject && !favoritesOnly && !recentOnly && <div className="bulk-actions">
        <label className="bulk-select-all"><input type="checkbox" checked={orderedFileSet.length > 0 && selectedFileIds.length === Math.min(100, orderedFileSet.length)} onChange={event => setSelectedFileIds(event.target.checked ? orderedFileSet.slice(0, 100).map(file => file.id) : [])}/><span>{t("Select files", "تحديد الملفات")}</span></label>
        {selectedFileIds.length > 0 && <>
          <span className="bulk-selected-count">{selectedFileIds.length} / 100</span>
          <CustomSelect className="filter-select bulk-select" value={bulkFolderId} onChange={setBulkFolderId} options={[{value:"__keep__",label:t("Keep current folder", "الاحتفاظ بالمجلد الحالي")},{value:"",label:t("Main folder", "المجلد الرئيسي")},...folders.map(folder=>({value:folder.id,label:folderDisplayName(folder.id,folders)}))]}/>
          <CustomSelect className="filter-select bulk-select" value={bulkAcademicType} onChange={setBulkAcademicType} placeholder={t("Keep content type", "الاحتفاظ بنوع المحتوى")} options={[{value:"",label:t("Keep content type", "الاحتفاظ بنوع المحتوى")},...academicOptions]}/>
          <button className="primary-btn" type="button" disabled={bulkBusy || (bulkFolderId === "__keep__" && !bulkAcademicType)} onClick={() => void bulkOrganize()}>{bulkBusy ? t("Applying…", "جارٍ التطبيق…") : t("Apply", "تطبيق")}</button>
          <button className="text-link" type="button" onClick={() => setSelectedFileIds([])}>{t("Clear", "إلغاء التحديد")}</button>
        </>}
      </div>}
      {orderedFileSet.length ? <div className={"file-list "+(!controlMode && viewMode==="grid" ? "file-card-grid" : "")}>{visibleFiles.map(file => {
        const duplicateCount = Number(file.duplicate_count || 0);
        return <div className={"file-row "+(selectedFileIds.includes(file.id) ? "selected" : "")} key={file.id}>
        {controlMode && canEdit && selectedSubject && !favoritesOnly && !recentOnly && <input className="file-select-checkbox" type="checkbox" checked={selectedFileIds.includes(file.id)} onChange={event => toggleSelectedFile(file.id, event.target.checked)} aria-label={t("Select file", "تحديد الملف")}/>}
        <div className="file-type">{fileIcon(file.content_type)}</div>
        <div className="file-info">
          <div className="file-name">{file.file_name}{duplicateCount > 1 && <span className="file-duplicate-label">{t("Exact copy ×", "نسخة مطابقة ×")}{duplicateCount}</span>}</div>
          <div className="file-meta">{[academicOptions.find(option => option.value === (file.academic_type || "other"))?.label, file.level_name, file.term_name, file.subject_name, (!selectedSubject || duplicateCount > 1 || favoritesOnly || recentOnly) ? (file.folder_path || file.folder_name) : null, formatBytes(file.size_bytes), relativeDate(recentOnly && file.last_opened_at ? file.last_opened_at : file.created_at, language)].filter(Boolean).join(" · ")}</div>
        </div>
        {controlMode && canEdit && file.can_edit && <CustomSelect className="filter-select file-academic-select compact" ariaLabel={t("Study content type", "نوع المحتوى الدراسي")} value={file.academic_type || "other"} onChange={value => onAcademicTypeChange(file.id, value)} options={academicOptions}/>}
        <button className="icon-btn favorite-file-btn" type="button" style={{ width: 33, height: 33 }} onClick={() => onToggleFavorite(file.id, !!file.is_favorite)} title={file.is_favorite ? t("Remove favorite", "إزالة من المفضلة") : t("Add favorite", "إضافة للمفضلة")}><Star size={14} fill={file.is_favorite ? "currentColor" : "none"}/></button>
        <button className="icon-btn" type="button" style={{width:33,height:33}} onClick={() => void openDetails(file)} title={t("File details and versions", "تفاصيل الملف والنسخ")}><Info size={14}/></button>
        <button className="icon-btn" type="button" style={{ width: 33, height: 33 }} onClick={() => preview(file)} title={t("Preview file", "معاينة الملف")}><ArrowUpRight size={14}/></button>
        {controlMode && canEdit && selectedSubject && !favoritesOnly && !recentOnly && <CustomSelect className="filter-select file-move-select compact" ariaLabel={t("Move file to folder", "نقل الملف إلى تقسيم")} value={file.folder_id || ""} disabled={movingFileId === file.id} onChange={value => void moveFile(file.id, value)} placeholder={t("Main folder", "المجلد الرئيسي")} options={[{value:"",label:t("Main folder", "المجلد الرئيسي")},...folders.map(folder=>({value:folder.id,label:folderDisplayName(folder.id,folders)}))]}/>}
        {controlMode && canEdit && file.can_delete && <button className="icon-btn" type="button" style={{ width: 33, height: 33 }} onClick={() => onDeleteFile(file.id)} title={t("Move to trash", "نقل إلى سلة المحذوفات")} aria-label={t("Move to trash", "نقل إلى سلة المحذوفات")}><Trash2 size={14}/></button>}
      </div>})}</div> : <div className="library-empty">
        <div className="empty-icon"><FolderOpen size={20}/></div>
        <b>{t("No files in this section yet", "مفيش ملفات في التقسيم ده لسه")}</b>
        <p>{search.trim() ? t("Try another keyword or clear the search and filters.", "جرّب كلمة بحث مختلفة أو امسح البحث والتصفية.") : favoritesOnly ? t("Mark any file with the star to keep it here.", "اضغط النجمة على أي ملف لإضافته إلى هنا.") : recentOnly ? t("Open a file from your library and it will appear here.", "افتح ملفًا من مكتبتك وسيظهر هنا.") : controlMode ? t("Upload files or choose another folder or subject.", "ارفع ملفات أو اختر مجلدًا أو مادة أخرى.") : t("Browse another subject or folder to find more study material.", "تصفح مادة أو مجلدًا آخر للعثور على ملفات دراسية.")}</p>
        {search.trim() && <button type="button" className="text-link" onClick={() => { onSearchChange(""); onFileKindChange("all"); onAcademicKindChange("all"); }}>{t("Clear search", "مسح البحث")}</button>}
      </div>}
      {orderedFileSet.length > pageSize && <div className="library-pagination">
        <span>{t("Showing", "عرض")} {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, orderedFileSet.length)} {t("of", "من")} {orderedFileSet.length}</span>
        <div>
          <button className="secondary-btn" type="button" disabled={currentPage <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>{t("Previous", "السابق")}</button>
          <span>{currentPage} / {pageCount}</span>
          <button className="secondary-btn" type="button" disabled={currentPage >= pageCount} onClick={() => setPage(value => Math.min(pageCount, value + 1))}>{t("Next", "التالي")}</button>
        </div>
      </div>}
    </section>
    {detailsFile && <div className="preview-backdrop details-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setDetailsFile(null); }}>
      <section className="details-dialog" role="dialog" aria-modal="true" aria-label={t("File details", "تفاصيل الملف")}>
        <header className="preview-head"><div><b>{detailsFile.file_name}</b><small>{detailsFile.subject_name} · {formatBytes(detailsFile.size_bytes)} · {detailsFile.content_type}</small></div><button className="icon-btn" type="button" onClick={() => setDetailsFile(null)} aria-label={t("Close details", "إغلاق التفاصيل")}><X size={15}/></button></header>
        <form className="details-form" onSubmit={event => { event.preventDefault(); if (controlMode) void saveDetails(event); }}>
          <label className="library-filter-field"><span>{t("Description", "الوصف")}</span><textarea className="field-textarea" value={detailsDescription} onChange={event => setDetailsDescription(event.target.value)} rows={3} maxLength={3000} readOnly={!controlMode || !detailsFile.can_edit} placeholder={t("What is this file about?", "الملف ده بيتكلم عن إيه؟")}/></label>
          <label className="library-filter-field"><span>{t("Tags — separate with commas", "وسوم — افصل بينها بفواصل")}</span><input className="field-input" value={detailsTags} onChange={event => setDetailsTags(event.target.value)} maxLength={500} readOnly={!controlMode || !detailsFile.can_edit} placeholder={t("anatomy, lecture 1, revision", "تشريح، محاضرة 1، مراجعة")}/></label>
          {versionsError && <div className="inline-error">{versionsError}</div>}
          {controlMode && (detailsFile.can_edit || detailsFile.can_upload) && <div className="details-form-actions">
            {detailsFile.can_upload && <button className="secondary-btn" type="button" onClick={replaceCurrentFile}>{t("Replace with new version", "استبدال بنسخة جديدة")}</button>}
            {detailsFile.can_edit && <button className="primary-btn" type="submit" disabled={detailsSaving}>{detailsSaving ? t("Saving…","جارٍ الحفظ…") : t("Save details","حفظ التفاصيل")}</button>}
          </div>}
        </form>
        <section className="version-history">
          <div className="version-history-heading"><b>{t("Version history", "سجل النسخ")}</b><span>{t("Current version", "النسخة الحالية")} {currentVersion}</span></div>
          {versionsLoading ? <div className="folder-empty">{t("Loading versions…", "جارٍ تحميل النسخ…")}</div> :
            versionHistory.length ? <div className="version-history-list">{versionHistory.map(version => <div className="version-history-row" key={version.id}>
              <div><b>{t("Version", "النسخة")} {version.version_number}</b><small>{relativeDate(version.created_at, language)} · {formatBytes(version.size_bytes)}</small></div>
              <a className="secondary-btn" href={"/api/files/version-stream?versionId="+encodeURIComponent(version.id)} target="_blank" rel="noreferrer">{t("Open", "فتح")}</a>
            </div>)}</div> : <div className="folder-empty">{t("No previous versions. Replacing this file will save its current version here.", "لا توجد نسخ سابقة. عند استبدال الملف سيتم حفظ النسخة الحالية هنا.")}</div>}
        </section>
      </section>
    </div>}
    {previewFile && <div className="preview-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setPreviewFile(null); }}>
      <section className="preview-dialog" role="dialog" aria-modal="true" aria-label={t("File preview", "معاينة الملف")}>
        <header className="preview-head"><div><b>{previewFile.file_name}</b><small>{formatBytes(previewFile.size_bytes)} · {previewFile.content_type}</small></div><div className="preview-actions"><button className="secondary-btn" type="button" onClick={() => onOpenFile(previewFile)}>{t("Open separately", "فتح منفصلًا")}</button><button className="icon-btn" type="button" onClick={() => setPreviewFile(null)} aria-label={t("Close preview", "إغلاق المعاينة")}><X size={15}/></button></div></header>
        <div className="preview-stage">
          {previewFile.content_type.startsWith("image/") ? <img src={"/api/files/stream?pathname="+encodeURIComponent(previewFile.pathname)} alt={previewFile.file_name}/> :
           previewFile.content_type.startsWith("video/") ? <video controls playsInline preload="metadata" src={"/api/files/stream?pathname="+encodeURIComponent(previewFile.pathname)}/> :
           previewFile.content_type.startsWith("audio/") ? <audio controls preload="metadata" src={"/api/files/stream?pathname="+encodeURIComponent(previewFile.pathname)}/> :
           <iframe title={previewFile.file_name} src={"/api/files/stream?pathname="+encodeURIComponent(previewFile.pathname)}/>}
        </div>
      </section>
    </div>}
  </div>;
}
