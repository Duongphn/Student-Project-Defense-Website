# Kế hoạch triển khai: Thông báo (toast) phản hồi cho mọi hành động

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hiển thị toast nhất quán cho thành công/thất bại của mọi hành động người dùng chủ động, dùng hạ tầng `sonner` sẵn có.

**Architecture:** Tạo một helper `notify` mỏng bọc `sonner`, rồi thêm `notify.success`/`notify.error` vào từng handler hành động chủ động. Hành động nền/polling/load trang giữ im lặng. Form auth giữ lỗi inline + thêm toast thành công.

**Tech Stack:** React 18 + TypeScript, Vite, `sonner@2.0.3` (đã gắn `<Toaster>` ở `App.tsx`). Alias import: `@/` → `frontend/src/`.

**Lưu ý về kiểm thử:** Frontend **không có** bộ test tự động. Vì vậy mỗi task dùng *xác minh thủ công* (chạy app, quan sát toast) thay cho unit test, cộng một bước build TypeScript để bắt lỗi biên dịch. Lệnh chạy từ thư mục `frontend/`.

**Lưu ý về nhánh git:** Spec đã commit trên `main`. Xác nhận nhánh đang làm việc với người dùng trước khi bắt đầu nếu cần nhánh riêng (`git checkout -b feat/action-toasts`). Các lệnh commit dưới đây không tự đổi nhánh.

---

## Cấu trúc file

- **Tạo mới:** `frontend/src/app/lib/notify.ts` — helper toast duy nhất.
- **Sửa:** các component có handler hành động chủ động (liệt kê theo task).
- **Không đụng:** `ui/sonner.tsx`, `App.tsx` (Toaster đã gắn), tầng `services/api.ts`, các handler load/polling.

Quy ước thông điệp lỗi: luôn truyền fallback tiếng Việt cụ thể; `notify.error(err, fallback)` tự lấy `err.message` nếu có.

---

### Task 1: Tạo helper `notify`

**Files:**
- Create: `frontend/src/app/lib/notify.ts`

- [ ] **Step 1: Tạo file helper**

```ts
// frontend/src/app/lib/notify.ts
import { toast } from 'sonner';

/**
 * Lớp tiện ích tập trung cho toast phản hồi hành động.
 * - success: hành động người dùng hoàn tất.
 * - error: hành động thất bại; tự lấy err.message (API đã gắn), fallback tiếng Việt.
 * Chỉ dùng cho hành động NGƯỜI DÙNG CHỦ ĐỘNG. Không dùng cho load nền/polling.
 */
export const notify = {
  success: (msg: string) => toast.success(msg),
  error: (err: unknown, fallback: string) =>
    toast.error((err as { message?: string } | null)?.message || fallback),
  info: (msg: string) => toast.info(msg),
};
```

- [ ] **Step 2: Build kiểm tra biên dịch**

Run: `npm run build`
Expected: Build thành công, không lỗi TypeScript.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/lib/notify.ts
git commit -m "feat(notify): add central toast helper"
```

---

### Task 2: UploadPage — upload, analyze, delete

**Files:**
- Modify: `frontend/src/app/components/UploadPage.tsx`

- [ ] **Step 1: Thêm import**

Thêm dòng import sau các import hiện có ở đầu file:

```ts
import { notify } from '@/app/lib/notify';
```

- [ ] **Step 2: Thay `alert` trong `processUpload` + thêm success**

Tìm (dòng ~119-123):

```ts
      setFiles((prev) => [newFile, ...prev]);
    } catch (error) {
      console.error('Upload failed:', error);
      alert('Tải lên thất bại. Vui lòng thử lại.');
    }
```

Thay bằng:

```ts
      setFiles((prev) => [newFile, ...prev]);
      notify.success('Tải lên thành công');
    } catch (error) {
      console.error('Upload failed:', error);
      notify.error(error, 'Tải lên thất bại. Vui lòng thử lại.');
    }
```

- [ ] **Step 3: Thêm toast vào `handleAnalyze`**

Tìm (dòng ~163-175):

```ts
      localStorage.setItem('analysisDocumentId', id);
      await loadDocuments();
    } catch (analyzeError) {
      console.error('Analysis error:', analyzeError);
      const fallback = currentFile?.type === 'video'
        ? 'Không thể hoàn tất phân tích video/audio. Vui lòng thử video ngắn hơn, rõ tiếng hơn hoặc kiểm tra cấu hình AI.'
        : 'Không thể hoàn tất phân tích. Vui lòng thử lại.';
      setAnalysisErrors((prev) => ({
        ...prev,
        [id]: analyzeError instanceof Error ? analyzeError.message || fallback : fallback,
      }));
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'error' } : f)));
    } finally {
```

Thay bằng:

```ts
      localStorage.setItem('analysisDocumentId', id);
      await loadDocuments();
      notify.success('Phân tích hoàn tất');
    } catch (analyzeError) {
      console.error('Analysis error:', analyzeError);
      const fallback = currentFile?.type === 'video'
        ? 'Không thể hoàn tất phân tích video/audio. Vui lòng thử video ngắn hơn, rõ tiếng hơn hoặc kiểm tra cấu hình AI.'
        : 'Không thể hoàn tất phân tích. Vui lòng thử lại.';
      const msg = analyzeError instanceof Error ? analyzeError.message || fallback : fallback;
      setAnalysisErrors((prev) => ({ ...prev, [id]: msg }));
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'error' } : f)));
      notify.error(analyzeError, fallback);
    } finally {
```

- [ ] **Step 4: Thêm toast vào `handleDelete`**

Tìm (dòng ~189-196):

```ts
  const handleDelete = async (id: string) => {
    try {
      await documentAPI.delete(id);
      setFiles((prev) => prev.filter((f) => f.id !== id));
    } catch (error) {
      console.error('Delete failed:', error);
    }
  };
```

Thay bằng:

```ts
  const handleDelete = async (id: string) => {
    try {
      await documentAPI.delete(id);
      setFiles((prev) => prev.filter((f) => f.id !== id));
      notify.success('Đã xóa tài liệu');
    } catch (error) {
      console.error('Delete failed:', error);
      notify.error(error, 'Không thể xóa tài liệu. Vui lòng thử lại.');
    }
  };
```

> KHÔNG sửa `pollDocumentStatus` (catch `/* retry */`) — giữ im lặng.

- [ ] **Step 5: Build kiểm tra**

Run: `npm run build`
Expected: Build thành công.

- [ ] **Step 6: Xác minh thủ công**

Chạy app, vào trang Upload. Tải 1 file hợp lệ → thấy toast xanh "Tải lên thành công". Bấm Phân tích → khi xong thấy "Phân tích hoàn tất"; gây lỗi (vd file lỗi/ngắt mạng) → toast đỏ. Xóa file → "Đã xóa tài liệu".

- [ ] **Step 7: Commit**

```bash
git add frontend/src/app/components/UploadPage.tsx
git commit -m "feat(upload): toast feedback for upload/analyze/delete"
```

---

### Task 3: CreateProjectPage — upload, analyze, delete

**Files:**
- Modify: `frontend/src/app/components/CreateProjectPage.tsx`

- [ ] **Step 1: Thêm import**

```ts
import { notify } from '@/app/lib/notify';
```

- [ ] **Step 2: Thay `alert` trong `processUpload` + success**

Tìm (dòng ~236-244):

```ts
    try {
      const up = await documentAPI.upload(file, sessionId ? { sessionId } : undefined);
      setFiles((prev) => [{ id: up._id, name: up.name, type: up.type, size: up.fileSize, status: up.status || 'uploaded' }, ...prev]);
    } catch {
      alert('Tải lên thất bại. Vui lòng thử lại.');
    } finally {
      setUploading(false);
    }
```

Thay bằng:

```ts
    try {
      const up = await documentAPI.upload(file, sessionId ? { sessionId } : undefined);
      setFiles((prev) => [{ id: up._id, name: up.name, type: up.type, size: up.fileSize, status: up.status || 'uploaded' }, ...prev]);
      notify.success('Tải lên thành công');
    } catch (error) {
      notify.error(error, 'Tải lên thất bại. Vui lòng thử lại.');
    } finally {
      setUploading(false);
    }
```

- [ ] **Step 3: Thêm toast vào `analyze` (giữ inline `errors[id]`)**

Tìm (dòng ~266-279):

```ts
      const final = await pollStatus(id);
      if (final === 'error') throw new Error('Server báo lỗi trong quá trình phân tích');
      localStorage.setItem('analysisDocumentId', id);
      const fresh: any = await documentAPI.get(id);
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: fresh.status, score: fresh.score } : f)));
    } catch (e) {
      const fallback = target?.type === 'video'
        ? 'Không thể hoàn tất phân tích video/audio. Thử video ngắn, rõ tiếng hơn.'
        : 'Không thể hoàn tất phân tích. Vui lòng thử lại.';
      setErrors((prev) => ({ ...prev, [id]: e instanceof Error ? e.message || fallback : fallback }));
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'error' } : f)));
    } finally {
```

Thay bằng:

```ts
      const final = await pollStatus(id);
      if (final === 'error') throw new Error('Server báo lỗi trong quá trình phân tích');
      localStorage.setItem('analysisDocumentId', id);
      const fresh: any = await documentAPI.get(id);
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: fresh.status, score: fresh.score } : f)));
      notify.success('Phân tích hoàn tất');
    } catch (e) {
      const fallback = target?.type === 'video'
        ? 'Không thể hoàn tất phân tích video/audio. Thử video ngắn, rõ tiếng hơn.'
        : 'Không thể hoàn tất phân tích. Vui lòng thử lại.';
      setErrors((prev) => ({ ...prev, [id]: e instanceof Error ? e.message || fallback : fallback }));
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, status: 'error' } : f)));
      notify.error(e, fallback);
    } finally {
```

- [ ] **Step 4: Thêm toast vào `removeFile`**

Tìm (dòng ~282-284):

```ts
  const removeFile = async (id: string) => {
    try { await documentAPI.delete(id); setFiles((prev) => prev.filter((f) => f.id !== id)); } catch { /* ignore */ }
  };
```

Thay bằng:

```ts
  const removeFile = async (id: string) => {
    try {
      await documentAPI.delete(id);
      setFiles((prev) => prev.filter((f) => f.id !== id));
      notify.success('Đã xóa tài liệu');
    } catch (error) {
      notify.error(error, 'Không thể xóa tài liệu. Vui lòng thử lại.');
    }
  };
```

> KHÔNG sửa `pollStatus` (catch `/* retry */`) và các catch `/* non-blocking */` cập nhật presentationMode (dòng ~34, 56) — giữ im lặng (nền).

- [ ] **Step 5: Build kiểm tra**

Run: `npm run build`
Expected: Build thành công.

- [ ] **Step 6: Xác minh thủ công**

Vào luồng tạo dự án: upload → toast "Tải lên thành công"; phân tích xong → "Phân tích hoàn tất"; xóa → "Đã xóa tài liệu". Gây lỗi để thấy toast đỏ.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/app/components/CreateProjectPage.tsx
git commit -m "feat(create-project): toast feedback for upload/analyze/delete"
```

---

### Task 4: QASimulatorPage — tạo bộ câu hỏi, làm lại, nộp đáp án

**Files:**
- Modify: `frontend/src/app/components/QASimulatorPage.tsx`

- [ ] **Step 1: Thêm import**

```ts
import { notify } from '@/app/lib/notify';
```

- [ ] **Step 2: Thêm toast vào `generateSession` (giữ inline `setSetupError`)**

Tìm (dòng ~271-285):

```ts
    try {
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject);
      setSessionId(session._id);
      setQuestions(mapQuestions(session.questions));
      setAnswers([]);
      setCurrentIndex(0);
      setUserAnswer('');
      setShowResult(false);
      setFinished(false);
      setHasStarted(true);
    } catch {
      setSetupError('Không tạo được câu hỏi Q&A. Vui lòng thử lại.');
    } finally {
      setLoadingQuestions(false);
    }
```

Thay bằng:

```ts
    try {
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject);
      setSessionId(session._id);
      setQuestions(mapQuestions(session.questions));
      setAnswers([]);
      setCurrentIndex(0);
      setUserAnswer('');
      setShowResult(false);
      setFinished(false);
      setHasStarted(true);
      notify.success('Đã tạo bộ câu hỏi');
    } catch (e) {
      setSetupError('Không tạo được câu hỏi Q&A. Vui lòng thử lại.');
      notify.error(e, 'Không tạo được câu hỏi Q&A. Vui lòng thử lại.');
    } finally {
      setLoadingQuestions(false);
    }
```

- [ ] **Step 3: Thêm error toast vào `handleSubmit`**

Tìm (dòng ~378-382):

```ts
    } catch {
      // Grading failed: restore the draft so the user can retry.
      setUserAnswer(sentAnswer);
      setPendingAnswer(null);
    }
```

Thay bằng:

```ts
    } catch (e) {
      // Grading failed: restore the draft so the user can retry.
      setUserAnswer(sentAnswer);
      setPendingAnswer(null);
      notify.error(e, 'Không chấm được câu trả lời. Vui lòng thử lại.');
    }
```

> Không thêm success toast cho nộp đáp án — UI đã hiện kết quả chấm điểm.

- [ ] **Step 4: Thêm error toast vào `handleRestart`**

Tìm (dòng ~403-408):

```ts
    try {
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject);
      setSessionId(session._id);
      setQuestions(mapQuestions(session.questions));
    } catch { /* ignore */ }
    setLoadingQuestions(false);
```

Thay bằng:

```ts
    try {
      const session = await qaAPI.generate(5, 'mixed', selectedDocumentId, subject);
      setSessionId(session._id);
      setQuestions(mapQuestions(session.questions));
      notify.success('Đã tạo bộ câu hỏi mới');
    } catch (e) {
      notify.error(e, 'Không tạo lại được câu hỏi. Vui lòng thử lại.');
    }
    setLoadingQuestions(false);
```

> KHÔNG sửa `resumeSession`, `openReview` (load phiên — giữ inline `setSetupError`), và `getSessions().catch(() => [])` (load nền).

- [ ] **Step 5: Build kiểm tra**

Run: `npm run build`
Expected: Build thành công.

- [ ] **Step 6: Xác minh thủ công**

Tạo bộ câu hỏi → toast "Đã tạo bộ câu hỏi". Nộp đáp án khi ngắt mạng → toast đỏ + giữ lại nháp. Làm lại → toast "Đã tạo bộ câu hỏi mới".

- [ ] **Step 7: Commit**

```bash
git add frontend/src/app/components/QASimulatorPage.tsx
git commit -m "feat(qa): toast feedback for generate/restart/submit"
```

---

### Task 5: EnglishLearningPage — sinh nội dung, đánh dấu từ đã học

**Files:**
- Modify: `frontend/src/app/components/EnglishLearningPage.tsx`

- [ ] **Step 1: Thêm import**

```ts
import { notify } from '@/app/lib/notify';
```

- [ ] **Step 2: Thêm toast vào `handleGenerate` (giữ inline `setDocError`)**

Tìm (dòng ~341-354):

```ts
    try {
      const data: DocumentEnglishSet = await englishAPI.generateDocumentSet(selectedDocumentId, force);
      setDocSet(data);
      setDocStatus('loaded');
      setVocabulary(data.vocabulary);
      setPhrases(data.phrases);
      setActiveFlashcard(null);
      await loadProgress(`doc:${selectedDocumentId}`, data.vocabulary.length);
    } catch (err: any) {
      const msg = err?.status === 422
        ? (err?.message || 'Tài liệu này không đủ nội dung chữ để sinh từ vựng')
        : (err?.message || 'Không thể sinh nội dung. Vui lòng thử lại.');
      setDocError(msg);
      // On 422 or error, keep whatever content is showing (static or previous doc set)
    } finally {
```

Thay bằng:

```ts
    try {
      const data: DocumentEnglishSet = await englishAPI.generateDocumentSet(selectedDocumentId, force);
      setDocSet(data);
      setDocStatus('loaded');
      setVocabulary(data.vocabulary);
      setPhrases(data.phrases);
      setActiveFlashcard(null);
      await loadProgress(`doc:${selectedDocumentId}`, data.vocabulary.length);
      notify.success('Đã sinh nội dung tiếng Anh');
    } catch (err: any) {
      const msg = err?.status === 422
        ? (err?.message || 'Tài liệu này không đủ nội dung chữ để sinh từ vựng')
        : (err?.message || 'Không thể sinh nội dung. Vui lòng thử lại.');
      setDocError(msg);
      notify.error(err, msg);
      // On 422 or error, keep whatever content is showing (static or previous doc set)
    } finally {
```

- [ ] **Step 3: Thêm error toast vào `learnWord` (giữ inline `setError`)**

Tìm (dòng ~324-333):

```ts
    } catch {
      setLearnedWords((prev) => {
        const next = new Set(prev);
        if (wasLearned) next.add(word);
        else next.delete(word);
        setProgressPercent(progressTotal > 0 ? Math.round((next.size / progressTotal) * 100) : 0);
        return next;
      });
      setError('Không thể cập nhật tiến độ. Vui lòng thử lại.');
    }
```

Thay bằng:

```ts
    } catch (e) {
      setLearnedWords((prev) => {
        const next = new Set(prev);
        if (wasLearned) next.add(word);
        else next.delete(word);
        setProgressPercent(progressTotal > 0 ? Math.round((next.size / progressTotal) * 100) : 0);
        return next;
      });
      setError('Không thể cập nhật tiến độ. Vui lòng thử lại.');
      notify.error(e, 'Không thể cập nhật tiến độ. Vui lòng thử lại.');
    }
```

> Không thêm success toast cho `learnWord` — UI checkbox/progress tự cập nhật. KHÔNG sửa `getVocabulary/getPhrases/getProgress/getSpecializations/getDocumentSet/documentAPI.list` (load).

- [ ] **Step 4: Build kiểm tra**

Run: `npm run build`
Expected: Build thành công.

- [ ] **Step 5: Xác minh thủ công**

Chọn tài liệu → Sinh nội dung → toast "Đã sinh nội dung tiếng Anh"; dùng tài liệu thiếu nội dung → toast đỏ 422. Đánh dấu từ khi ngắt mạng → toast đỏ + hoàn tác checkbox.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/components/EnglishLearningPage.tsx
git commit -m "feat(english): toast feedback for generate/learn-word"
```

---

### Task 6: AIAnalysisPage — làm mới phân tích (chỉ khi bấm nút)

**Files:**
- Modify: `frontend/src/app/components/AIAnalysisPage.tsx`

- [ ] **Step 1: Thêm import**

```ts
import { notify } from '@/app/lib/notify';
```

- [ ] **Step 2: Toast chỉ khi `isManualRefresh` (load trên mount giữ im lặng)**

Tìm (dòng ~269-279):

```ts
    try {
      const selectedDocumentId = localStorage.getItem('analysisDocumentId') || undefined;
      const data = await analysisAPI.getLatest(selectedDocumentId);
      setAnalysisData(data);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Không thể tải kết quả phân tích');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
```

Thay bằng:

```ts
    try {
      const selectedDocumentId = localStorage.getItem('analysisDocumentId') || undefined;
      const data = await analysisAPI.getLatest(selectedDocumentId);
      setAnalysisData(data);
      setError('');
      if (isManualRefresh) notify.success('Đã làm mới phân tích');
    } catch (err: any) {
      setError(err.message || 'Không thể tải kết quả phân tích');
      if (isManualRefresh) notify.error(err, 'Không thể tải kết quả phân tích');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
```

> KHÔNG sửa `getOverall` (catch `/* shown as empty */`) — load nền.

- [ ] **Step 3: Build kiểm tra**

Run: `npm run build`
Expected: Build thành công.

- [ ] **Step 4: Xác minh thủ công**

Mở trang Phân tích AI: lần tải đầu KHÔNG có toast. Bấm "Làm mới" → toast "Đã làm mới phân tích"; ngắt mạng rồi bấm → toast đỏ.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/AIAnalysisPage.tsx
git commit -m "feat(analysis): toast feedback on manual refresh only"
```

---

### Task 7: ProfilePage — lưu hồ sơ

**Files:**
- Modify: `frontend/src/app/components/ProfilePage.tsx`

> `changePassword` đã có toast — giữ nguyên. `toast` đã được import sẵn ở file này; vẫn thêm import `notify` để đồng nhất.

- [ ] **Step 1: Thêm import**

```ts
import { notify } from '@/app/lib/notify';
```

- [ ] **Step 2: Thêm toast cho lưu hồ sơ**

Tìm (dòng ~182-187):

```ts
      await refreshUser();
      setIsEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch { /* ignore */ }
    setIsSaving(false);
```

Thay bằng:

```ts
      await refreshUser();
      setIsEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      notify.success('Đã lưu hồ sơ');
    } catch (error) {
      notify.error(error, 'Không thể lưu hồ sơ. Vui lòng thử lại.');
    }
    setIsSaving(false);
```

- [ ] **Step 3: Build kiểm tra**

Run: `npm run build`
Expected: Build thành công.

- [ ] **Step 4: Xác minh thủ công**

Sửa hồ sơ → Lưu → toast "Đã lưu hồ sơ". Ngắt mạng rồi lưu → toast đỏ.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/components/ProfilePage.tsx
git commit -m "feat(profile): toast feedback when saving profile"
```

---

### Task 8: Admin — khóa/mở user + sửa lỗi load feedback

**Files:**
- Modify: `frontend/src/app/components/AdminUsersPage.tsx`
- Modify: `frontend/src/app/components/AdminFeedbackPage.tsx`

- [ ] **Step 1: Thêm import vào AdminUsersPage**

```ts
import { notify } from '@/app/lib/notify';
```

- [ ] **Step 2: Thêm toast vào `handleLockConfirm`**

Tìm (dòng ~39-44):

```ts
  const handleLockConfirm = async () => {
    if (!confirmLock) return;
    await adminAPI.lockUser(confirmLock.id, confirmLock.lock);
    setConfirmLock(null);
    fetchUsers();
  };
```

Thay bằng:

```ts
  const handleLockConfirm = async () => {
    if (!confirmLock) return;
    const willLock = confirmLock.lock;
    try {
      await adminAPI.lockUser(confirmLock.id, willLock);
      setConfirmLock(null);
      fetchUsers();
      notify.success(willLock ? 'Đã khóa người dùng' : 'Đã mở khóa người dùng');
    } catch (error) {
      notify.error(error, 'Không thể cập nhật trạng thái người dùng. Vui lòng thử lại.');
    }
  };
```

- [ ] **Step 3: Sửa `load` của AdminFeedbackPage cho đúng quy tắc (load → không toast)**

Trong `frontend/src/app/components/AdminFeedbackPage.tsx`, tìm (dòng ~44-55):

```ts
  const load = async () => {
    setLoading(true);
    try {
      const data = await adminAPI.getFeedback({ page, limit, status: statusFilter, type: typeFilter });
      setItems(data.items);
      setTotal(data.total);
    } catch (err: any) {
      toast.error(err?.message || 'Không tải được danh sách phản hồi');
    } finally {
      setLoading(false);
    }
  };
```

Thay bằng:

```ts
  const load = async () => {
    setLoading(true);
    try {
      const data = await adminAPI.getFeedback({ page, limit, status: statusFilter, type: typeFilter });
      setItems(data.items);
      setTotal(data.total);
    } catch {
      // Load nền: lỗi để danh sách trống (empty state), không toast theo quy tắc.
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };
```

> `markResolved` đã có toast success/error đúng — giữ nguyên. Nếu sau khi sửa, `toast` không còn được dùng ở đâu khác trong file thì bỏ import `toast` để tránh cảnh báo unused; nếu `markResolved` vẫn dùng `toast` thì giữ import.

- [ ] **Step 4: Build kiểm tra**

Run: `npm run build`
Expected: Build thành công (chú ý lỗi "unused import toast" nếu có — xử lý theo ghi chú Step 3).

- [ ] **Step 5: Xác minh thủ công**

Admin → Users: khóa/mở 1 user → toast tương ứng; ngắt mạng → toast đỏ. Admin → Feedback: lỗi tải danh sách KHÔNG sinh toast (hiện trạng thái trống); đánh dấu xử lý vẫn toast như cũ.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/components/AdminUsersPage.tsx frontend/src/app/components/AdminFeedbackPage.tsx
git commit -m "feat(admin): toast on lock user; silence feedback load errors"
```

---

### Task 9: SessionDetailPage — phân tích, thêm/thay file

**Files:**
- Modify: `frontend/src/app/components/SessionDetailPage.tsx`

- [ ] **Step 1: Thêm import**

```ts
import { notify } from '@/app/lib/notify';
```

- [ ] **Step 2: Thêm toast vào `analyzeDoc`**

Tìm (dòng ~66-78):

```ts
  const analyzeDoc = async (docId: string) => {
    setBusy(docId);
    try {
      await documentAPI.analyze(docId, {});
      const final = await pollStatus(docId);
      if (final === 'error') throw new Error('Phân tích thất bại');
      await load();
    } catch (e: any) {
      setError(e?.message || 'Phân tích thất bại');
    } finally {
      setBusy(null);
    }
  };
```

Thay bằng:

```ts
  const analyzeDoc = async (docId: string) => {
    setBusy(docId);
    try {
      await documentAPI.analyze(docId, {});
      const final = await pollStatus(docId);
      if (final === 'error') throw new Error('Phân tích thất bại');
      await load();
      notify.success('Phân tích hoàn tất');
    } catch (e: any) {
      setError(e?.message || 'Phân tích thất bại');
      notify.error(e, 'Phân tích thất bại');
    } finally {
      setBusy(null);
    }
  };
```

- [ ] **Step 3: Thêm toast vào `onAddFile`**

Tìm (dòng ~81-96):

```ts
  const onAddFile = async (file: File) => {
    if (!sessionId) return;
    setBusy('__add__');
    try {
      const up = await documentAPI.upload(file, { sessionId });
      setBusy(up._id);
      await documentAPI.analyze(up._id, {});
      const final = await pollStatus(up._id);
      if (final === 'error') throw new Error('Phân tích thất bại');
      await load();
    } catch (e: any) {
      setError(e?.message || 'Tải lên / phân tích thất bại');
    } finally {
      setBusy(null);
    }
  };
```

Thay bằng:

```ts
  const onAddFile = async (file: File) => {
    if (!sessionId) return;
    setBusy('__add__');
    try {
      const up = await documentAPI.upload(file, { sessionId });
      setBusy(up._id);
      await documentAPI.analyze(up._id, {});
      const final = await pollStatus(up._id);
      if (final === 'error') throw new Error('Phân tích thất bại');
      await load();
      notify.success('Đã thêm và phân tích tài liệu');
    } catch (e: any) {
      setError(e?.message || 'Tải lên / phân tích thất bại');
      notify.error(e, 'Tải lên / phân tích thất bại');
    } finally {
      setBusy(null);
    }
  };
```

- [ ] **Step 4: Thêm toast vào `onReplaceFile`**

Tìm (dòng ~99-114):

```ts
  const onReplaceFile = async (file: File, targetDocId: string) => {
    if (!sessionId) return;
    setBusy(targetDocId);
    try {
      const up = await documentAPI.upload(file, { sessionId, replacesDocumentId: targetDocId });
      setBusy(up._id);
      await documentAPI.analyze(up._id, {});
      const final = await pollStatus(up._id);
      if (final === 'error') throw new Error('Phân tích thất bại');
      await load();
    } catch (e: any) {
      setError(e?.message || 'Tải lại / phân tích thất bại');
    } finally {
      setBusy(null);
    }
  };
```

Thay bằng:

```ts
  const onReplaceFile = async (file: File, targetDocId: string) => {
    if (!sessionId) return;
    setBusy(targetDocId);
    try {
      const up = await documentAPI.upload(file, { sessionId, replacesDocumentId: targetDocId });
      setBusy(up._id);
      await documentAPI.analyze(up._id, {});
      const final = await pollStatus(up._id);
      if (final === 'error') throw new Error('Phân tích thất bại');
      await load();
      notify.success('Đã thay thế và phân tích tài liệu');
    } catch (e: any) {
      setError(e?.message || 'Tải lại / phân tích thất bại');
      notify.error(e, 'Tải lại / phân tích thất bại');
    } finally {
      setBusy(null);
    }
  };
```

> KHÔNG sửa `pollStatus` và `load`/`documentAPI.get` (catch `/* retry */`) — giữ im lặng.

- [ ] **Step 5: Build kiểm tra**

Run: `npm run build`
Expected: Build thành công.

- [ ] **Step 6: Xác minh thủ công**

Mở chi tiết phiên: phân tích lại 1 tài liệu → toast hoàn tất; thêm file mới → "Đã thêm và phân tích tài liệu"; thay file → "Đã thay thế và phân tích tài liệu". Gây lỗi để thấy toast đỏ.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/app/components/SessionDetailPage.tsx
git commit -m "feat(session-detail): toast feedback for analyze/add/replace file"
```

---

### Task 10: Auth — toast thành công (giữ lỗi inline)

**Files:**
- Modify: `frontend/src/app/components/LoginPage.tsx`
- Modify: `frontend/src/app/components/RegisterPage.tsx`

> `ForgotPasswordPage` đã có `toast.success` khi đặt lại mật khẩu — giữ nguyên, không sửa.

- [ ] **Step 1: Thêm import vào LoginPage**

```ts
import { notify } from '@/app/lib/notify';
```

- [ ] **Step 2: Toast thành công khi đăng nhập thường**

Tìm (dòng ~56-58):

```ts
    try {
      const user = await login(email, password);
      onLoginSuccess(user);
```

Thay bằng:

```ts
    try {
      const user = await login(email, password);
      notify.success('Đăng nhập thành công');
      onLoginSuccess(user);
```

- [ ] **Step 3: Toast thành công khi đăng nhập Google**

Tìm (dòng ~73-75):

```ts
    try {
      const user = await loginWithGoogle(credential);
      onLoginSuccess(user);
```

Thay bằng:

```ts
    try {
      const user = await loginWithGoogle(credential);
      notify.success('Đăng nhập thành công');
      onLoginSuccess(user);
```

> Giữ nguyên các `setError(...)` inline — không thêm error toast cho form auth.

- [ ] **Step 4: Thêm import vào RegisterPage**

```ts
import { notify } from '@/app/lib/notify';
```

- [ ] **Step 5: Toast thành công khi đăng ký**

Tìm (dòng ~128-132):

```ts
      setIsLoading(false);
      setDone(true);
      sessionStorage.setItem('thesiscore_just_registered', '1');
      await new Promise((r) => setTimeout(r, 1000));
      onRegisterSuccess();
```

Thay bằng:

```ts
      setIsLoading(false);
      setDone(true);
      sessionStorage.setItem('thesiscore_just_registered', '1');
      notify.success('Đăng ký thành công');
      await new Promise((r) => setTimeout(r, 1000));
      onRegisterSuccess();
```

> Giữ `setErrors({ email: ... })` inline — không thêm error toast.

- [ ] **Step 6: Build kiểm tra**

Run: `npm run build`
Expected: Build thành công.

- [ ] **Step 7: Xác minh thủ công**

Đăng nhập đúng → toast "Đăng nhập thành công" (toast vẫn hiện sau khi chuyển trang vì Toaster gắn ở App root). Đăng nhập sai → lỗi inline, KHÔNG toast. Đăng ký thành công → toast "Đăng ký thành công".

- [ ] **Step 8: Commit**

```bash
git add frontend/src/app/components/LoginPage.tsx frontend/src/app/components/RegisterPage.tsx
git commit -m "feat(auth): success toast on login/register (keep inline errors)"
```

---

### Task 11: Rà soát cuối + cập nhật GitNexus index

**Files:** không sửa code; xác minh tổng thể.

- [ ] **Step 1: Build toàn bộ lần cuối**

Run: `npm run build`
Expected: Build thành công, không lỗi.

- [ ] **Step 2: Quét còn sót `alert(` không?**

Run (từ gốc repo): `git grep -n "alert(" -- frontend/src`
Expected: Không còn dòng `alert('Tải lên thất bại...')` nào ở UploadPage/CreateProjectPage (kết quả rỗng hoặc chỉ còn alert không liên quan tới hành động đã xử lý).

- [ ] **Step 3: Xác minh phạm vi thay đổi (nếu dùng GitNexus)**

Run: `npx gitnexus analyze` (cập nhật index sau khi đã commit).
Nếu `.gitnexus/meta.json` có `stats.embeddings > 0`, dùng `npx gitnexus analyze --embeddings` để giữ embeddings.

- [ ] **Step 4: Xác minh thủ công tổng thể**

Đi một vòng các luồng: upload, tạo dự án, QA, English, phân tích AI, profile, admin, auth — xác nhận toast xuất hiện đúng màu/nội dung và các đường load/polling KHÔNG spam toast.

---

## Self-Review (đã thực hiện khi viết kế hoạch)

**Spec coverage:**
- notify helper → Task 1 ✓
- UploadPage (upload/analyze/delete + thay alert) → Task 2 ✓
- CreateProjectPage (upload/analyze/delete + thay alert) → Task 3 ✓
- QASimulatorPage (generate/submit/restart) → Task 4 ✓
- EnglishLearningPage (generate/learnWord) → Task 5 ✓
- AIAnalysisPage (manual refresh) → Task 6 ✓
- ProfilePage (save profile; changePassword đã có) → Task 7 ✓
- AdminUsersPage (lock) + AdminFeedbackPage (load → silent) → Task 8 ✓
- SessionDetailPage (analyze/add/replace) → Task 9 ✓
- Auth success toasts (Login/Register; Forgot đã có) → Task 10 ✓
- Quy tắc "load không toast", "polling im lặng", "form auth giữ inline" → tôn trọng xuyên suốt ✓

**Placeholder scan:** Mọi step có code đầy đủ, không TBD/TODO. ✓

**Type consistency:** `notify.success(msg: string)`, `notify.error(err: unknown, fallback: string)`, `notify.info(msg: string)` dùng nhất quán ở mọi task. ✓

**Lưu ý đã biết:** AdminDocumentsPage / AdminUserDetailPanel / Dashboard chỉ có thao tác load → không nằm trong phạm vi (không có hành động chủ động cần toast).
