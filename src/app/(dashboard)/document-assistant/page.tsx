"use client"

import * as React from "react"
import { addDoc, collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, updateDoc, writeBatch } from "firebase/firestore"
import { deleteObject, getDownloadURL, ref, uploadBytesResumable, type UploadTask } from "firebase/storage"
import { Bot, Check, File, FileSpreadsheet, FileText, Folder, FolderOpen, FolderPlus, Loader2, Send, Trash2, Upload, X } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { db, storage } from "@/lib/firebase/config"
import { cn } from "@/lib/utils"
import { useStore } from "@/lib/store"

type AssistantDocument = {
  id: string
  name: string
  type: string
  size: number
  storagePath: string
  downloadUrl: string
  uploadedAt: string
  uploadedBy: string
  folderId?: string | null
}

type AssistantFolder = {
  id: string
  name: string
  createdAt: string
}

type ChatMessage = {
  id: string
  role: "user" | "assistant"
  text: string
  sources?: Array<{ fileName: string; reference: string }>
}

type UploadProgress = {
  fileName: string
  fileIndex: number
  totalFiles: number
  percent: number
}

const ACCEPTED_EXTENSIONS = ["pdf", "docx", "xlsx", "xls", "txt", "csv"]
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024

const fileIcon = (type: string, name: string) => {
  if (/\.(xlsx|xls|csv)$/i.test(name)) return FileSpreadsheet
  if (/\.(pdf|docx|txt)$/i.test(name)) return FileText
  return File
}

const formatBytes = (bytes: number) => bytes < 1024 * 1024
  ? `${Math.max(1, Math.round(bytes / 1024))} KB`
  : `${(bytes / 1024 / 1024).toFixed(1)} MB`

export default function DocumentAssistantPage() {
  const { currentUser, hasPermission } = useStore()
  const { toast } = useToast()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const chatEndRef = React.useRef<HTMLDivElement>(null)
  const uploadTaskRef = React.useRef<UploadTask | null>(null)
  const [documents, setDocuments] = React.useState<AssistantDocument[]>([])
  const [folders, setFolders] = React.useState<AssistantFolder[]>([])
  const [activeFolderId, setActiveFolderId] = React.useState("all")
  const [uploadFolderId, setUploadFolderId] = React.useState("root")
  const [bulkFolderId, setBulkFolderId] = React.useState("root")
  const [newFolderName, setNewFolderName] = React.useState("")
  const [showFolderInput, setShowFolderInput] = React.useState(false)
  const [creatingFolder, setCreatingFolder] = React.useState(false)
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set())
  const [search, setSearch] = React.useState("")
  const [question, setQuestion] = React.useState("")
  const [messages, setMessages] = React.useState<ChatMessage[]>([])
  const [uploading, setUploading] = React.useState(false)
  const [uploadProgress, setUploadProgress] = React.useState<UploadProgress | null>(null)
  const [failedFiles, setFailedFiles] = React.useState<File[]>([])
  const [movingDocuments, setMovingDocuments] = React.useState(false)
  const [deletingDocumentId, setDeletingDocumentId] = React.useState<string | null>(null)
  const [asking, setAsking] = React.useState(false)
  const [loadingDocuments, setLoadingDocuments] = React.useState(true)

  const hasLegacyManage = hasPermission("manage_document_assistant")
  const canAsk = hasLegacyManage || hasPermission("ask_document_assistant")
  const canUpload = hasLegacyManage || hasPermission("upload_document_assistant")
  const canDelete = hasLegacyManage || hasPermission("delete_document_assistant")
  const canView = hasPermission("view_document_assistant") || canAsk || canUpload || canDelete

  React.useEffect(() => {
    if (!canView) return
    const unsubscribe = onSnapshot(
      query(collection(db, "aiDocuments"), orderBy("uploadedAt", "desc"), limit(100)),
      snapshot => {
        setDocuments(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as AssistantDocument)))
        setLoadingDocuments(false)
      },
      () => {
        setLoadingDocuments(false)
        toast({ title: "Hata", description: "Doküman listesi yüklenemedi.", variant: "destructive" })
      },
    )
    return unsubscribe
  }, [canView, toast])

  React.useEffect(() => {
    if (!canView) return
    const unsubscribe = onSnapshot(
      query(collection(db, "aiDocumentFolders"), orderBy("name", "asc"), limit(100)),
      snapshot => setFolders(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as AssistantFolder))),
      () => toast({ title: "Hata", description: "Klasörler yüklenemedi.", variant: "destructive" }),
    )
    return unsubscribe
  }, [canView, toast])

  React.useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, asking])

  const filteredDocuments = React.useMemo(() => documents.filter(document => {
    const matchesFolder = activeFolderId === "all"
      || (activeFolderId === "root" ? !document.folderId : document.folderId === activeFolderId)
    return matchesFolder && document.name.toLocaleLowerCase("tr-TR").includes(search.toLocaleLowerCase("tr-TR"))
  }), [activeFolderId, documents, search])

  const folderCount = (folderId: string) => documents.filter(document =>
    folderId === "all" ? true : folderId === "root" ? !document.folderId : document.folderId === folderId,
  ).length

  const toggleDocument = (id: string) => setSelectedIds(previous => {
    const next = new Set(previous)
    if (next.has(id)) next.delete(id)
    else if (next.size < 5) next.add(id)
    else toast({ title: "Belge sınırı", description: "Bir soruda en fazla 5 belge seçebilirsiniz." })
    return next
  })

  const uploadFiles = async (files: File[]) => {
    if (!files.length || !currentUser || !canUpload) return

    const invalidFile = files.find(file => {
      const extension = file.name.split(".").pop()?.toLocaleLowerCase("tr-TR") || ""
      return !ACCEPTED_EXTENSIONS.includes(extension) || file.size > MAX_UPLOAD_BYTES
    })
    if (invalidFile) {
      toast({ title: "Dosya yüklenemedi", description: "PDF, Word, Excel veya metin dosyaları en fazla 50 MB olabilir. Görsel dosyalar desteklenmez.", variant: "destructive" })
      return
    }

    setUploading(true)
    setFailedFiles([])
    try {
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index]
        const safeName = file.name.replace(/[^a-zA-Z0-9ğüşöçıİĞÜŞÖÇ._-]/g, "-")
        const targetFolderId = uploadFolderId === "root" ? null : uploadFolderId
        const storagePath = `document-assistant/${targetFolderId || "root"}/${Date.now()}-${crypto.randomUUID()}-${safeName}`
        const storageRef = ref(storage, storagePath)
        const task = uploadBytesResumable(storageRef, file, { contentType: file.type || "application/octet-stream" })
        uploadTaskRef.current = task
        try {
          await new Promise<void>((resolve, reject) => task.on(
            "state_changed",
            snapshot => setUploadProgress({
              fileName: file.name,
              fileIndex: index + 1,
              totalFiles: files.length,
              percent: Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100),
            }),
            reject,
            resolve,
          ))
          const downloadUrl = await getDownloadURL(task.snapshot.ref)
          await addDoc(collection(db, "aiDocuments"), {
            name: file.name,
            type: file.type || "application/octet-stream",
            size: file.size,
            storagePath,
            downloadUrl,
            uploadedAt: new Date().toISOString(),
            uploadedBy: currentUser.name,
            uploadedById: currentUser.id,
            folderId: targetFolderId,
          })
        } catch (error) {
          const canceled = typeof error === "object" && error !== null && "code" in error && error.code === "storage/canceled"
          if (!canceled) setFailedFiles(files.slice(index))
          throw error
        }
      }
      toast({ title: "Yükleme tamamlandı", description: `${files.length} dosya doküman arşivine eklendi.` })
    } catch (error) {
      const canceled = typeof error === "object" && error !== null && "code" in error && error.code === "storage/canceled"
      toast(canceled
        ? { title: "Yükleme iptal edildi" }
        : { title: "Yükleme başarısız", description: "Bağlantıyı kontrol edip başarısız dosyaları yeniden deneyebilirsiniz.", variant: "destructive" })
    } finally {
      uploadTaskRef.current = null
      setUploading(false)
      setUploadProgress(null)
    }
  }

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ""
    void uploadFiles(files)
  }

  const createFolder = async () => {
    const name = newFolderName.trim()
    if (!name || !currentUser || !canUpload || creatingFolder) return
    if (folders.some(folder => folder.name.toLocaleLowerCase("tr-TR") === name.toLocaleLowerCase("tr-TR"))) {
      toast({ title: "Klasör mevcut", description: "Aynı isimde bir klasör zaten bulunuyor." })
      return
    }
    setCreatingFolder(true)
    try {
      const created = await addDoc(collection(db, "aiDocumentFolders"), {
        name,
        createdAt: new Date().toISOString(),
        createdBy: currentUser.name,
        createdById: currentUser.id,
      })
      setActiveFolderId(created.id)
      setUploadFolderId(created.id)
      setBulkFolderId(created.id)
      setNewFolderName("")
      setShowFolderInput(false)
      toast({ title: "Klasör oluşturuldu" })
    } catch {
      toast({ title: "Klasör oluşturulamadı", variant: "destructive" })
    } finally {
      setCreatingFolder(false)
    }
  }

  const moveDocument = async (documentId: string, folderId: string) => {
    if (!canUpload) return
    try {
      await updateDoc(doc(db, "aiDocuments", documentId), { folderId: folderId === "root" ? null : folderId })
      toast({ title: "Dosya taşındı" })
    } catch {
      toast({ title: "Dosya taşınamadı", variant: "destructive" })
    }
  }

  const moveSelectedDocuments = async () => {
    if (!canUpload || selectedIds.size === 0 || movingDocuments) return
    setMovingDocuments(true)
    try {
      const batch = writeBatch(db)
      selectedIds.forEach(documentId => {
        batch.update(doc(db, "aiDocuments", documentId), {
          folderId: bulkFolderId === "root" ? null : bulkFolderId,
        })
      })
      await batch.commit()
      const movedCount = selectedIds.size
      setSelectedIds(new Set())
      toast({ title: "Dosyalar taşındı", description: `${movedCount} dosya seçilen klasöre taşındı.` })
    } catch {
      toast({ title: "Dosyalar taşınamadı", variant: "destructive" })
    } finally {
      setMovingDocuments(false)
    }
  }

  const handleDelete = async (document: AssistantDocument) => {
    if (!canDelete || deletingDocumentId || !window.confirm(`“${document.name}” dosyası kalıcı olarak silinsin mi?`)) return
    setDeletingDocumentId(document.id)
    try {
      try {
        await deleteObject(ref(storage, document.storagePath))
      } catch (error) {
        const storageCode = typeof error === "object" && error !== null && "code" in error ? String(error.code) : ""
        if (storageCode !== "storage/object-not-found") throw error
      }
      await deleteDoc(doc(db, "aiDocuments", document.id))
      setSelectedIds(previous => {
        const next = new Set(previous)
        next.delete(document.id)
        return next
      })
      toast({ title: "Dosya silindi" })
    } catch {
      toast({ title: "Silme başarısız", description: "Dosya silinemedi.", variant: "destructive" })
    } finally {
      setDeletingDocumentId(null)
    }
  }

  const askQuestion = async () => {
    const trimmedQuestion = question.trim()
    const selectedDocuments = documents.filter(document => selectedIds.has(document.id))
    if (!canAsk || !trimmedQuestion || selectedDocuments.length === 0 || asking) return

    setMessages(previous => [...previous, { id: crypto.randomUUID(), role: "user", text: trimmedQuestion }])
    setQuestion("")
    setAsking(true)
    try {
      const response = await fetch("/api/document-assistant/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmedQuestion,
          documents: selectedDocuments.map(({ name, type, downloadUrl }) => ({ name, type, url: downloadUrl })),
        }),
      })
      const responseText = await response.text()
      let result: { answer?: string; sources?: ChatMessage["sources"]; error?: string }
      try {
        result = JSON.parse(responseText) as typeof result
      } catch {
        throw new Error("Doküman analiz servisi geçerli bir yanıt vermedi. Lütfen sayfayı yenileyip tekrar deneyin.")
      }
      if (!response.ok || !result.answer) throw new Error(result.error || "Yanıt alınamadı.")
      setMessages(previous => [...previous, {
        id: crypto.randomUUID(), role: "assistant", text: result.answer!, sources: result.sources,
      }])
    } catch (error) {
      setMessages(previous => [...previous, {
        id: crypto.randomUUID(), role: "assistant",
        text: error instanceof Error ? error.message : "Dokümanlar analiz edilemedi.",
      }])
    } finally {
      setAsking(false)
    }
  }

  if (!canView) {
    return <Card><CardContent className="p-10 text-center text-sm text-slate-500">Doküman Asistanı erişim yetkiniz bulunmuyor.</CardContent></Card>
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-col gap-3 rounded-xl border bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-blue-600 p-2.5 text-white"><Bot className="h-5 w-5" /></div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Doküman Asistanı</h1>
            <p className="text-xs text-slate-500">Belgelerinizi seçin ve içeriği hakkında kısa, kaynaklı cevaplar alın.</p>
          </div>
        </div>
        {canUpload && (
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <input ref={fileInputRef} type="file" multiple className="hidden" accept=".pdf,.docx,.xlsx,.xls,.txt,.csv" onChange={handleUpload} />
            <div className="flex flex-col gap-1 sm:items-end">
              <label htmlFor="upload-folder" className="text-[11px] font-medium text-slate-500">Yüklenecek klasör</label>
              <select
                id="upload-folder"
                value={uploadFolderId}
                onChange={event => setUploadFolderId(event.target.value)}
                disabled={uploading}
                className="h-9 min-w-48 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
              >
                <option value="root">Klasörsüz</option>
                {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
              </select>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                {uploadProgress ? `%${uploadProgress.percent}` : "Dosya Yükle"}
              </Button>
              {uploading && <Button variant="outline" onClick={() => uploadTaskRef.current?.cancel()}>İptal</Button>}
              {!uploading && failedFiles.length > 0 && <Button variant="outline" onClick={() => void uploadFiles(failedFiles)}>Yeniden Dene</Button>}
            </div>
            {uploadProgress && (
              <div className="w-full min-w-64 sm:w-72">
                <div className="mb-1 flex justify-between gap-3 text-[11px] text-slate-600"><span className="truncate">{uploadProgress.fileName}</span><span>{uploadProgress.fileIndex}/{uploadProgress.totalFiles}</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${uploadProgress.percent}%` }} /></div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid min-h-[calc(100vh-190px)] gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHeader className="space-y-3 border-b p-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Klasörler</CardTitle>
              {canUpload && <Button variant="ghost" size="sm" className="h-8 px-2" onClick={() => setShowFolderInput(previous => !previous)}><FolderPlus className="mr-1.5 h-4 w-4" />Yeni</Button>}
            </div>
            {showFolderInput && (
              <div className="flex gap-2">
                <Input value={newFolderName} onChange={event => setNewFolderName(event.target.value)} onKeyDown={event => { if (event.key === "Enter") void createFolder() }} placeholder="Klasör adı" className="h-8" maxLength={60} autoFocus />
                <Button size="sm" className="h-8" onClick={() => void createFolder()} disabled={!newFolderName.trim() || creatingFolder}>{creatingFolder ? <Loader2 className="h-4 w-4 animate-spin" /> : "Ekle"}</Button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setActiveFolderId("all")} className={cn("flex items-center gap-2 rounded-md border px-3 py-2 text-left text-xs font-medium", activeFolderId === "all" ? "border-blue-500 bg-blue-50 text-blue-700" : "hover:bg-slate-50")}><FolderOpen className="h-4 w-4" /><span className="min-w-0 flex-1 truncate">Tümü</span><span>{folderCount("all")}</span></button>
              <button type="button" onClick={() => setActiveFolderId("root")} className={cn("flex items-center gap-2 rounded-md border px-3 py-2 text-left text-xs font-medium", activeFolderId === "root" ? "border-blue-500 bg-blue-50 text-blue-700" : "hover:bg-slate-50")}><Folder className="h-4 w-4" /><span className="min-w-0 flex-1 truncate">Klasörsüz</span><span>{folderCount("root")}</span></button>
            </div>
            {folders.length > 0 && <div className="flex gap-2 overflow-x-auto pb-1">{folders.map(folder => <button key={folder.id} type="button" onClick={() => setActiveFolderId(folder.id)} className={cn("flex shrink-0 items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium", activeFolderId === folder.id ? "border-blue-500 bg-blue-50 text-blue-700" : "hover:bg-slate-50")}><Folder className="h-4 w-4" /><span className="max-w-32 truncate">{folder.name}</span><span>{folderCount(folder.id)}</span></button>)}</div>}
            <div className="flex items-center justify-between border-t pt-3"><CardTitle className="text-sm">Dokümanlar</CardTitle><Badge variant="secondary">{selectedIds.size}/5 seçili</Badge></div>
            {canUpload && selectedIds.size > 0 && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-2">
                <p className="mb-2 text-[11px] font-medium text-blue-800">Seçili dosyaları klasöre taşı</p>
                <div className="flex gap-2">
                  <select
                    aria-label="Taşınacak klasör"
                    value={bulkFolderId}
                    onChange={event => setBulkFolderId(event.target.value)}
                    disabled={movingDocuments}
                    className="min-w-0 flex-1 rounded-md border border-blue-200 bg-white px-2 text-xs text-slate-700"
                  >
                    <option value="root">Klasörsüz</option>
                    {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                  </select>
                  <Button size="sm" className="h-8 shrink-0" onClick={() => void moveSelectedDocuments()} disabled={movingDocuments}>
                    {movingDocuments ? <Loader2 className="h-4 w-4 animate-spin" /> : "Taşı"}
                  </Button>
                </div>
              </div>
            )}
            <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Dosya ara..." className="h-9" />
          </CardHeader>
          <ScrollArea className="h-[calc(100vh-430px)] min-h-[330px]">
            <CardContent className="space-y-2 p-3">
              {loadingDocuments && <div className="flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin" /></div>}
              {!loadingDocuments && filteredDocuments.length === 0 && <p className="p-8 text-center text-xs text-slate-500">Henüz doküman yüklenmedi.</p>}
              {filteredDocuments.map(document => {
                const Icon = fileIcon(document.type, document.name)
                const selected = selectedIds.has(document.id)
                return (
                  <div key={document.id} className={cn("group flex w-full items-center gap-1 rounded-lg border p-1 transition", selected ? "border-blue-500 bg-blue-50" : "border-slate-200 hover:bg-slate-50")}>
                    <button type="button" onClick={() => toggleDocument(document.id)} className="flex min-w-0 flex-1 items-center gap-3 p-2 text-left">
                      <div className={cn("rounded-md p-2", selected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600")}><Icon className="h-4 w-4" /></div>
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{document.name}</p><p className="text-[11px] text-slate-500">{formatBytes(document.size)} · {document.uploadedBy}</p></div>
                      {selected && <Check className="h-4 w-4 text-blue-600" />}
                    </button>
                    {canUpload && (
                      <select title="Dosyanın klasörü" aria-label={`${document.name} klasörü`} value={document.folderId || "root"} onChange={event => void moveDocument(document.id, event.target.value)} className="w-24 rounded border bg-white px-1.5 py-1 text-[10px] text-slate-600">
                        <option value="root">Klasörsüz</option>
                        {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                      </select>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        title="Dosyayı sil"
                        aria-label={`${document.name} dosyasını sil`}
                        onClick={() => void handleDelete(document)}
                        disabled={deletingDocumentId !== null}
                        className="shrink-0 rounded-md p-2 text-red-500 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {deletingDocumentId === document.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                      </button>
                    )}
                  </div>
                )
              })}
            </CardContent>
          </ScrollArea>
        </Card>

        <Card className="flex min-h-[560px] flex-col overflow-hidden">
          <CardHeader className="flex-row items-center justify-between border-b p-4">
            <div><CardTitle className="text-sm">Soru ve Cevap</CardTitle><p className="mt-1 text-xs text-slate-500">Yanıt yalnızca seçili belgelerden hazırlanır.</p></div>
            {messages.length > 0 && <Button variant="ghost" size="sm" onClick={() => setMessages([])}><X className="mr-1 h-4 w-4" />Temizle</Button>}
          </CardHeader>
          <ScrollArea className="min-h-0 flex-1">
            <div className="space-y-4 p-5">
              {messages.length === 0 && (
                <div className="mx-auto mt-20 max-w-md text-center"><Bot className="mx-auto mb-3 h-10 w-10 text-blue-500" /><h2 className="font-semibold">Belgeleriniz hakkında soru sorun</h2><p className="mt-2 text-sm text-slate-500">Soldan en fazla 5 belge seçin. Cevaplar kısa tutulur ve kullanılan dosyalar belirtilir.</p></div>
              )}
              {messages.map(message => <div key={message.id} className={cn("max-w-[85%] rounded-xl px-4 py-3 text-sm", message.role === "user" ? "ml-auto bg-blue-600 text-white" : "border bg-slate-50 text-slate-800")}><p className="whitespace-pre-wrap">{message.text}</p>{message.sources && message.sources.length > 0 && <div className="mt-3 border-t border-slate-200 pt-2"><p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">Kaynaklar</p>{message.sources.map((source, index) => <p key={`${source.fileName}-${index}`} className="text-xs text-slate-600">{source.fileName} · {source.reference}</p>)}</div>}</div>)}
              {asking && <div className="flex w-fit items-center gap-2 rounded-xl border bg-slate-50 px-4 py-3 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Belgeler inceleniyor...</div>}
              <div ref={chatEndRef} />
            </div>
          </ScrollArea>
          <div className="border-t bg-white p-4">
            <div className="flex gap-2">
              <Textarea value={question} onChange={event => setQuestion(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void askQuestion() } }} placeholder={!canAsk ? "Soru sorma yetkiniz bulunmuyor" : selectedIds.size ? "Sorunuzu yazın..." : "Önce soldan belge seçin"} disabled={!canAsk || !selectedIds.size || asking} className="min-h-[48px] resize-none" />
              <Button size="icon" className="h-12 w-12 shrink-0" onClick={() => void askQuestion()} disabled={!canAsk || !question.trim() || !selectedIds.size || asking}><Send className="h-4 w-4" /></Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
