# Component giao diện (design D)

Tất cả nằm ở `src/components/ui/`, import từ một chỗ:

```tsx
import {Button, Card, Table, QuestionBlock} from '../../components/ui';
```

Style nạp cùng module (`ui.css`, `layout/layout.css`, `exam/exam.css`), token ở `src/styles/tokens.css`.
Xem trực tiếp: **`/dev/ui`** (mọi component), `/dev/ui/hs` (layout HS, đổi cỡ 390 ↔ 1280), `/dev/ui/admin`, `/dev/ui/lam-bai` (phòng thi mẫu). Trang này chỉ có khi chạy dev.

Nguyên tắc: component **không tự gọi API, không đọc store** — nhận dữ liệu qua props. Thiếu component thì thêm vào đây (kèm test trong `ui.test.tsx` / `exam/exam.test.tsx`), không viết lại ở từng màn.

## Cơ bản

| Component | Props chính | Dùng khi |
|---|---|---|
| `Button` | `variant` primary · secondary · ghost · danger, `size` sm · md · lg, `block`, `iconOnly`, `loading`, `loadingText`, `icon` | Mọi nút. `loading` = quay + chặn bấm (chống bấm 2 lần). |
| `buttonClass(opts)` | cùng tuỳ chọn như `Button` | Cho `<Link>` trông như nút: `<Link className={buttonClass({variant: 'primary'})}>` |
| `Card`, `CardTitle`, `PageTitle` | `size` lg · md, `tone` error, `flush` (không padding), `as` | Khối nội dung; tiêu đề thẻ / trang (Patrick Hand) |
| `Badge`, `StatusBadge`, `STATUS_BADGE` | `tone` ok · sun · sun-strong · err · draft · title · popular; `status` graded · pending · inProgress · paid · failed… | Nhãn trạng thái. Dùng `StatusBadge` khi trạng thái có sẵn trong bảng chữ. |
| `TitleChip`, `TITLE_TONE` | `title` {key, name}, `icon` | Danh hiệu học sinh (SPT-64): newbie xám, diligent xanh, warrior vàng, conqueror tím. Key lạ → kiểu newbie. |
| `FilterChip` | `selected`, `onChange(selected)` | Chip lọc (môn, loại lệch) |
| `StatPill` | `kind` title · star · turns · grading, `size`, `to`, `label` | Ô thống kê trên header |
| `Avatar`, `Medal`, `initialsOf` | `name` / `initials`, `size` 36 · 40, `to`; `Medal rank` 1–3 | Avatar chữ cái; huy chương hạng |
| `ProgressBar` | `value`, `max`, `label` (bắt buộc, cho trình đọc màn hình), `caption`, `showCount` | Thanh tiến độ vàng |
| `Switch` | `checked`, `onChange`, `label` | Công tắc (ẩn tên bảng xếp hạng) |
| `Tabs` / `SegmentedControl` | `items`, `value`, `onChange`, `aria-label`, `idPrefix` (Tabs) | Tabs = có panel (`role=tabpanel` do màn tự vẽ); SegmentedControl = chọn một giá trị lọc |
| `WaveLine` | `variant` mobile · web | Đường gợn dưới header |

## Ô nhập

| Component | Props chính | Ghi chú |
|---|---|---|
| `TextField`, `TextArea`, `Select` | `label` (bắt buộc), `hint`, `error`, `size` lg (TextField) ; `options`, `placeholder` (Select) | Tự nối `aria-describedby` / `aria-invalid` |
| `PasswordField` | như `TextField` | Có nút mắt "Hiện/Ẩn mật khẩu" 44×44 |
| `DateField` | `value` / `onChange` theo **ISO `YYYY-MM-DD`**, `min`, `max` | Hiển thị và gõ **dd/mm/yyyy** bất kể ngôn ngữ trình duyệt (ô date gốc của Chrome hiện mm/dd/yyyy). Tự chèn `/`; ngày sai hoặc ngoài khoảng → báo lỗi khi rời ô, không gọi `onChange`. Hàm phụ `parseDmy`, `isoToDmy`, `maskDmy`. |

```tsx
<DateField label='Từ ngày' value={from} max={to || undefined} onChange={v => setFrom(v)}/>
```

## Bảng, hộp thoại, trạng thái

| Component | Props chính | Ghi chú |
|---|---|---|
| `Table`, `Column` | `columns` (`key`, `header`, `render`, `align`, `emphasis`, **`sticky`**, `width` (px, đặt chiều rộng cột), `ariaSort` (cột đang sắp xếp → `aria-sort` trên `th`)), `rows`, `rowKey`, `caption` (bắt buộc), `minWidth`, `isHighlighted`, `empty`, **`toolbar`**, **`bare`** | Bảng rộng cuộn ngang trong thẻ, có bóng mép báo còn cột. `sticky` ghim cột (Thao tác) bên phải — tự bỏ ghim nếu cột rộng hơn 45% khung. `toolbar` = tiêu đề/bộ lọc trong thẻ; `bare` khi màn đã tự bọc thẻ (`<Card flush className='vt-table-card'>`). |
| `Modal` | `open`, `onClose` (bỏ = không đóng được), `title`, `footer`, `size` sm · md · **lg (760px, SPT-148)**, `placement` center · sheet, `showClose`, `initialFocus` | Khoá focus trong hộp, Esc đóng, khoá cuộn trang. **SPT-153:** hộp cao tối đa bằng màn trừ lề; tiêu đề + ✕ cố định trên, `footer` cố định dưới, chỉ `.vt-modal-body` cuộn (cả center, sheet, mobileSheet). Popover danh sách đề HS (`.x-pop`): tiêu đề cố định, chỉ danh sách cuộn |
| `ConfirmDialog` | `open`, `title`, `message`, `confirmLabel`, `cancelLabel`, `tone` danger, `loading`, `onConfirm`, `onCancel` | Focus vào nút an toàn (huỷ) |
| `notify.success / .error`, `ToastCard` | `(title, description?, action?)`; `action = {label, to}` thêm nút liên kết trong toast ("Xem đề", hiện 8 giây) | Toast design D trên `<Toaster position='bottom-right'/>` của react-hot-toast (góc dưới để không che thanh menu editor) |
| `EmptyState` | `title`, `description`, `icon`, `action`, `bare` | Trạng thái rỗng |
| `ErrorState` | `title`, `description`, `onRetry`, `retrying` | Lỗi + "Thử lại" |
| `Loading` | `variant` page (mặc định, trong khung app) · boot (mở app, có logo, giữa màn) · inline (khối con trong trang đã hiện: không cao tối thiểu, đệm 24px) | Đang tải: bút chì viết + "Đang tải…", `role=status` `aria-live=polite`. Trễ 300ms mới hiện, chữ không đổi, reduced-motion → hình tĩnh. Thay toàn bộ `Skeleton`/`SkeletonCard`/`components/Loading` cũ (SPT-139). Màn chờ dữ liệu: `if (!data) return <Loading/>`; lỗi vẫn là `ErrorState` |
| `Refreshable`, `useRefreshing` | `Refreshable` bọc vùng dữ liệu (không bọc bộ lọc) | Tải lại khi đã có dữ liệu: dữ liệu cũ mờ 55% + `aria-busy`, header hiện vệt dạ quang (`WaveLine busy`). Dựa trên react-query toàn cục (query đang fetch, có dữ liệu hoặc placeholder), sau 300ms. Query poll nền gắn `meta: {silent: true}` để không kích hoạt |
| `MetaChips` | `items` (ReactNode, bỏ qua giá trị falsy), `className` | Dòng chip dữ liệu dưới tiêu đề trang (số bài, số môn…) thay cho câu giải thích — quy tắc 6 |

```tsx
const columns: Column<Pkg>[] = [
    {key: 'name', header: 'Tên gói', emphasis: 'strong'},
    {key: 'actions', header: 'Thao tác', sticky: true, render: p => <IconButton variant='outline' label='Sửa gói' icon={<icons.IconEdit/>}/>},
];
<Table caption='Danh sách gói' columns={columns} rows={list} rowKey={p => p.id} minWidth={760}/>
```

## Layout (`layout/`)

| Component | Props chính | Dùng khi |
|---|---|---|
| `StudentLayout` | `name`, `turns`, `stars`, `title`, `navMobile`, `navWeb`, `accountTo` | Khung mọi màn HS (đã dùng trong `pages/student/StudentShell.tsx`): header dính + bottom nav (điện thoại) / menu trên (web) |
| `AdminLayout` | `name`, `nav` | Khung `/manage/*`; menu: Giáo viên · Học sinh · Môn học · Gói thi · Doanh thu · Giao dịch; header (SPT-77) chỉ có nhãn Admin + avatar + **nút đăng xuất dạng icon có viền** (`IconButton`, tooltip "Đăng xuất"; không còn chữ "Quản trị viên"), xuống dòng dưới menu ở 390px |
| `IconButton` | `label` (bắt buộc: `aria-label` + `title` + tooltip hiện khi hover **và** focus bàn phím), `icon`, `variant` outline·ghost, `to` (thành link), `tipEnd`, `tipBelow` | Nút icon 44×44 dùng chung (SPT-77): đăng xuất Admin, thao tác trong bảng (xem chi tiết, khoá/mở khoá, đặt lại mật khẩu). Sau này áp cho header GV/HS. Từ SPT-91 dùng cả cho ✕ xoá câu/phần/đáp án, ↑ ↓ trong `CreateFromBank`, xoá ảnh bài làm. Khoá/Mở khoá dạng chữ trong dòng bảng là nút nhỏ có viền (`Button danger sm` / `secondary sm`, quy tắc 9; bảng giáo viên hiện dùng nút icon). Icon mới ở `icons.tsx`: `IconLogout`, `IconArrowRight`, `IconLock`, `IconUnlock`, `IconKey` |
| `WebLayout` | `nav`, `navLabel`, `right` | Khung web chung |
| `HeaderSticky`, `StudentStats`, `BottomNav` | `variant`, `nav`, `right` ; `turns`, `stars`, `title` ; `items` | Thành phần của các layout trên |
| `PageColumns` | `main`, `side` | Bố cục 2 cột web (cột phụ ≤ 380px), xuống 1 cột trên điện thoại |
| `STUDENT_NAV_MOBILE`, `STUDENT_NAV_WEB`, `ADMIN_NAV`, `isNavActive` | `NavItem` {to, label, end, **also**} | Menu. `also` = các đường dẫn con cũng tô mục này (Kết quả/Xem lại/Lịch sử → "Đề thi"; Gói → "Tôi"). |

## Màn làm bài (`exam/`)

| Component | Props chính | Ghi chú |
|---|---|---|
| `ExamLayout` | `header`, `children` (cả đề), `aside` (web) | Trang trắng, header dính, cột phải dính ở web |
| `ExamHeader` | `title`, `secondsLeft` (**null = không giới hạn**), `answered`, `total`, `onExit`, `onSubmit`, `submitting`, `strip` | Đồng hồ đỏ khi ≤ 5 phút. Màn chỉ đưa số giây — tự tính từ hạn của server. |
| `ExamBanner` | `tone` error · warn, `note`, `icon`, `children` | Dải dưới header: "Còn dưới 5 phút…", "Mất kết nối…" |
| `ExamSharedInfo` | `items?` (HTML) | Khối "Cho biết" (đề có `shared_info`): đặt trong `strip` của header sticky, luôn hiện đủ, không thu gọn |
| `ExamSection` | `id`, `title`, `note` | Một phần (I–IV) |
| `QuestionBlock` | `kind` choice · truefalse · short · essay, `number`, `prompt`, `value`, `onChange`, `flagged`, `onToggleFlag`, `disabled`; choice: `options`; truefalse: `statements`; essay: `editor` | Chỉ hiển thị — màn giữ đáp án, tự lưu, nộp. Đ/S: bấm lại ý đã chọn = xoá lựa chọn; trắc nghiệm không bỏ chọn được. |
| `QuestionNumberStrip`, `QuestionGrid` | `questions` (QuestionStatus), `current`, `onJump`, `onOpenAll`; `parts` (`badge` «Đã khoá»/«Chưa mở»), `showHeading`, `footer`, `plainCount`; ô `lock` không nhảy câu (SPT-193); `lockUi {hint, press}` (SPT-196): ô và nhãn bị khoá có `title`, bấm ô hoặc nhãn «Chưa mở» mở hộp «Sang phần tự luận», phần đã khoá bấm không làm gì | Dải số câu (điện thoại) và lưới "Đi tới câu" (sheet / cột phải web; thân lưới tự cuộn và giữ ô câu đang xem trong vùng thấy, `footer` luôn thấy). Màn làm bài tạo `parts` bằng `gridParts` (`pages/exam/paper.ts`): mỗi Phần một nhóm; đề rút ngân hàng có khung gửi mỗi khối một section, section không có tiêu đề nối vào nhóm trước (SPT-186) |
| `ExamEnd`, `AutosaveNote` | `answered`, `total`, `flagged`, `savedAt`, `saving`, `offline`, `saveError`, `errorMessage`, `onSubmit`, `disabled` | Khối "Hết đề" + dòng "Đã lưu tự động lúc…" / "Đang lưu…" / "Mất kết nối" |
| Hàm: `formatClock`, `countTrueFalse`, `countWords`, `WARN_SECONDS` | | |

Cách các component này được nối với API: [lam-bai.md](lam-bai.md).

## Thành phần dùng chung cũ (`src/components/`)

| File | Dùng khi |
|---|---|
| `SafeHtml.tsx` (`renderHTML(html)`) | Mọi nội dung đề do giáo viên nhập: lọc XSS (DOMPurify) + vẽ công thức `<span data-latex>` bằng KaTeX; hình lỗi tải → khung xám "Không tải được hình…" (`.vt-img-broken`) |
| `Passage.tsx` | Đoạn văn dùng chung cho một nhóm câu (in một lần ở câu đầu nhóm, theo `data.passageId`) |
| `Editor.tsx` | TipTap — ô tự luận của học sinh, editor soạn đề của giáo viên |
| `OutOfTurnsModal.tsx` | Hộp "Bạn đã hết lượt thi" (HS-HetLuot) khi API trả 402 |

## Khung và logic màn giáo viên (SPT-57)

| Thành phần | Ghi chú |
|---|---|
| `TeacherLayout`, `TEACHER_NAV` (`ui/layout`) | Khung giáo viên, menu 3 mục (Môn & đề · Ngân hàng câu hỏi · Chấm bài): menu trên (web) / dưới (điện thoại), badge số bài chờ chấm (`usePendingCount`), nút **Đăng xuất** ở cả header điện thoại và web (`useAuthStore.signOut`) |
| `queries/questionBank.ts` | `useBanks`, `useBankSubjects`, `useCreateBank`, `useRemoveBank`, `useBankStock`, `readTemplateFile` (`import_docx/layout`), `useCreateFromBank`, `useDrawInfo`, `useDrawExam`; khoá cache `bankKeys` |
| `ImportExam` (v4, vào ngân hàng) | `ReviewList` / `RowMark` / `rowStatus` / `ReviewRow` (`ImportReview.tsx`): danh sách đề, **mỗi đề một nhãn trạng thái** (Ổn / Lưu ý / Lỗi / Thiếu Câu n / Đã có / n khối trùng / Trùng nhau / Đã lưu / Chưa lưu / Không nhập), không có ô chọn; nút «/» thu cột thành thanh 56px (chữ dọc + mỗi đề một chấm), lựa chọn nhớ trong `localStorage` `spt.import.list` (bọc try/catch). `NoteLines` / `issueNote` (`ImportIssues.tsx`): **mỗi cảnh báo một dòng** dưới Tên đề (Lỗi trước Lưu ý), không nút, **không chặn lưu**; cảnh báo thiếu câu lấy câu đầu của `message` BE (`issueLine`, issue có `missing: [n]`), và `COUNT_MISMATCH`/`NUMBER_GAP` cùng Phần bị ẩn để khỏi nói hai lần. `DupDialog` / `DupNote` / `suspects` / `saveNotes` / `BankAlert` (`ImportAlerts.tsx`): hộp "Có N chỗ nghi trùng", khối nghi trùng trong đề, lỗi lưu một phần (thành dòng Lỗi / Đã lưu). `ImportSource.tsx` (`SourceView`, `pdfPages`): xem PDF bản gốc. `ImportFiles` (danh sách file, thẻ trái bước 1). Một nút nhập: `submit()` kiểm trùng (`check_duplicates`) rồi `saveToBank()`; `dropDup[exam.id+block.id]` = khối bị bỏ khỏi lần nhập (`withoutBlocks`). Bố cục chuyển cột bằng CSS + `useMediaQuery(DESKTOP)` (từ 1024px 3 cột, dưới đó ô chọn "Đang xem đề i/N" + nút Bản gốc toàn màn; không còn tab). Chặn lưu chỉ còn ở đường ngân hàng cho câu thiếu đáp án đúng / Đúng-Sai không đủ 4 ý (Q12/Q13), **cảnh báo nặng không còn chặn**. `SummaryBar` có `cut` (ngân hàng theo khối): cột Phần · Dạng · "Câu đọc được / cần" · Điểm (không có `declared` thì "Khối sẽ cắt" · "Số câu"), Phần thiếu câu tô đỏ "15/16 · thiếu Câu 9", tổng không ghi "đủ" khi thiếu; ngân hàng nguyên đề (`plain`) bỏ cột Dạng/Khối sẽ cắt; nhánh `?folder=` giữ bảng đầy đủ. Button `loading` dùng `aria-disabled` + `aria-busy` (không `disabled`) |
| `ImportExam` (lời giải) | Câu có `data.explanation` (SPT-62) hiện khối "Lời giải" gập được, qua `SafeHtml`; `max_score`/`explanation` giữ nguyên khi đổi loại câu, `block_type` bị bỏ |
| `ImportExam` (bản gốc) | SPT-70 · cột phải = **PDF của chính file Word** (BE đổi bằng LibreOffice). `Api.uploadBlob('import_docx/pdf', file)` gọi song song với `preview` → `URL.createObjectURL` → `<iframe>` (không thư viện). SPT-149: `SourceView` thêm `#toolbar=0&navpanes=0&view=FitH` (ẩn thanh công cụ của trình xem); nút ‹ › và −/+ của mình chỉ đổi `#page=` / `#zoom=` (iframe dựng lại bằng `key`). Tổng trang đếm bằng `/Count` trong PDF (`pdfPages`, không đọc được thì chỉ hiện "Trang n"). **Chưa có trang bắt đầu của từng đề** (BE chưa trả) nên đề nào cũng mở ở trang 1. Từ 1024px: cột dính khi cuộn (`top` dưới header), tên file + nút trang/zoom chung một hàng ở ≥1280px. Dưới 1024px: nút "Bản gốc" mở toàn màn có ✕ (`role=dialog`); PDF vẫn được gọi. Đang dựng: chữ chờ; lỗi (503…): "Không có bản gốc cho file này." |
| `exam-creation/imageUpload.ts` | SPT-69 · `uploadImages(value, cache)`: trước `check_duplicates`/`save`/`exam/create`, tìm mọi `<img src="data:…">` trong đề (mọi trường), dedupe, upload **từng ảnh** qua `image/upload` (`Api.upload`), thay `src` bằng đường dẫn **tương đối** `/api/image/view/<id>` (không lưu domain tuyệt đối vào DB). State trên màn vẫn giữ base64 để xem trước. Đứt mạng giữa chừng: báo lỗi rõ, `ImageCache` (ref của màn) giữ ảnh đã lên, bấm lưu lại chỉ upload phần thiếu; server trả id cũ (200) với ảnh trùng. 413 JSON hiện câu tiếng Việt từ `error` (`Api.upload` giờ cũng gắn `code` = status khi server trả HTML) |
| `exam-creation/importRules.ts` | Luật thuần của màn nhập đề, có test: `toUnits` (gộp các ý Đúng/Sai cùng `passageId` thành một câu), `isMissingKey` (Q12), `isBadTrueFalse` (Q13, dùng lại được cho editor), `saveBlocker`, `examStats`, `partRows`, `replaceUnit`, `fileProblem`, `importErrorText`, và các hàm sửa payload (`setType`, `setPassage`, `setAnswer`, `removeQuestions`…) |
| `CreateFromBank` — môn và thời gian | Ngân hàng của môn lọc theo `subject_id` (SPT-179, không khớp theo tên). Số phút lấy `duration` của đề mẫu (`import_docx/layout`), không có thì 60; giáo viên vẫn sửa được. Ngân hàng chưa migrate (`subject_name` rỗng): badge môn hiện chuỗi `subject` cũ |
| `Dashboard.tsx` → `TeacherHome` + `SubjectList` / `SubjectDetail` / `ExamMenu` / `CreateMenu` / `ExamPage` (Môn & đề v2, 20/11) | Màn Môn & đề hai cột: `SubjectNav` (cột môn) / `SubjectCards` (điện thoại), `SubjectDetail` (bộ lọc `FilterChip`, thẻ đề, `CreateWays` khi môn trống), `ExamMenu` (⋯: popover ≥1024px, bottom sheet ở dưới), `useExamActions` (xuất bản, chuyển về nháp, nhân bản, chuyển môn, xoá + `ConfirmDialog` / `Modal`, dùng chung màn môn và `ExamPage`), `examMeta.ts` (nhãn nguồn, "12 câu · 10 điểm · 90 phút", "hôm nay 14:05"). Icon mới `IconWordDoc`, `IconBankRows`, `IconMore` |
| `exam-creation/ScoreField.tsx` | Ô điểm từng câu: mặc định theo `defaultScore`, nhãn "đã chỉnh", "↺ mặc định", cảnh báo tự luận chưa có điểm |
| `examRules.ts` (SPT-67) | `publishProblems` (chặn Xuất bản/In = `examProblems` + tự luận thiếu điểm), `reviewHints` ("Nên xem lại"), `defaultScore`, `unitScore`, `scoreData`, `withDefaultScores`, `examTotal` |
| `Editor` (`components/Editor.tsx`, SPT-83, SPT-115) | `variant` **teacher** (mặc định, soạn đề: đủ nút) · **student** (Σ, Ω, không ảnh, không bảng) · **compact** (chỉ B, I, danh sách, Σ: nhận xét chấm; dán bảng chỉ giữ chữ) · `maxChars` (hiện "n / max ký tự" khi gần hết, đỏ khi quá; nơi lưu tự chặn bằng `textLength` (`components/textLength.ts`)) · `disableStyle` (không thanh công cụ) · `onLive` (gọi mỗi lần gõ, `onChange` thì trễ 500 ms). Thanh công cụ `EditorToolbar.tsx`: nhóm chính hoàn tác · B I U · Σ · Ω · ảnh · "…"; nhóm phụ gạch ngang, chỉ số, bảng, căn lề, danh sách. Dưới 640px nhóm phụ ẩn sau "…". **Bảng**: `TableDialog` (hàng × cột 1–8, hàng đầu là tiêu đề), thanh sửa bảng hiện khi con trỏ trong bảng. **Công thức** (`MathDialog`, SPT-156): ô gõ trực quan kiểu Word, mẫu nhanh chèn tại con trỏ, chế độ *Hoá học* (gõ `H2O`, `<=>`; tự bọc `\ce{}` bằng `toCe`), mhchem bật ở cả Editor và `SafeHtml`. **Ký tự đặc biệt**: `CharDialog` (lưới 6 cột, tab cuộn ngang, có nút ×). Hộp Công thức / Bảng / Ký tự là bottom-sheet có tay nắm ở ≤ 640px (`Modal mobileSheet`). **Dán / kéo thả ảnh** (`useImageUploads`): chỉ JPG/PNG ≤ 2 MB (chặn trước khi tải), tải qua `image/upload`, lỗi hiện tại chỗ (Thử lại / Bỏ), trong lúc tải `useUploadStore.pending > 0` nên nút Lưu / Xuất bản (CreateExam, sửa câu import, chấm bài) bị khoá — BE bỏ ảnh `data:` |
| `MathDialog` | `open`, `latex`, `onCancel`, `onDone(latex)` | Hộp "Chèn công thức" / "Sửa công thức" (SPT-156, bản vẽ `DS-Editor-CongThuc`): hai chế độ **Toán / Hoá học**. Toán: ô gõ **MathLive luôn hiện và focus sẵn**, gõ kiểu Word (`x^2`, `a/b`, `sqrt`, `pi`, `<=`, `->` là inline shortcut mặc định của MathLive); nhóm **Mẫu nhanh / Hàm số / Ký hiệu** chèn vào đúng chỗ con trỏ (`insert` với `#@` = chữ đang chọn, `#?` = ô trống), không hiện số mẫu hay mã. Còn ô trống (`\placeholder`) thì hiện "Còn n ô trống…" và tắt nút chính; công thức sai (KaTeX báo) thì viền đỏ + khung lỗi bằng lời thường. `latex` có sẵn (kể cả đọc từ Word) → tiêu đề "Sửa công thức", nút "Lưu công thức", con trỏ cuối ô; `\ce{…}` vào thẳng Hoá học. **Nâng cao (LaTeX)** là liên kết nhỏ, mặc định đóng; ô mã và ô trực quan đồng bộ hai chiều. Hoá học giữ ô gõ chữ + Chèn nhanh + Mẫu + Xem trước, bỏ dòng "Mã lưu". Dạng lưu không đổi: `<span data-latex>`, Hoá học bọc `\ce{}` (`toCe`), hiển thị bằng KaTeX (`\placeholder{}` còn trống → `\square`). Điện thoại: bottom-sheet, `visualViewport` đặt biến `--vt-kb` (cao bàn phím) để sheet nằm trên bàn phím (`ui.css`). Dùng **MathLive** (dependency, anh Thịnh đồng ý 27/10), **chỉ tải khi mở Σ** (`import('mathlive')` trong effect → chunk riêng ~820 kB, 227 kB gzip). Font lấy từ KaTeX CSS sẵn có |
| `ImageDialog` | `open`, `onClose`, `onInsert(src)` | GV chèn ảnh vào câu hỏi: tải qua `image/upload` (SPT-69), chèn đường dẫn **tương đối** `/api/image/view/<id>`. `imageProblem(file)` dùng chung: ảnh ≤ 2 MB |
| `pages/exam/AnswerImages.tsx` | `questionId`, `initial` (= `markedImages`), `disabled` | Khu "Ảnh bài làm" dưới ô tự luận: tối đa 3 ảnh, `n/3`, × xoá, bấm xem to. Mỗi ảnh tải **ngay** (`answer_image/upload/<câu>`, không đi theo autosave chữ); điện thoại: Chụp ảnh (`capture=environment`) + Chọn từ thư viện, máy tính: Tải ảnh lên. Ảnh riêng tư: `<img>` gắn `?token=` (`answerImageUrl`). Hết giờ/khoá: chỉ xem. `AnswerImageThumbs` dùng lại để xem ảnh ở Xem lại (HS) và Chi tiết bài nộp (GV) |


## Editor: onChange không bị mất (SPT-92)

`Editor` gộp các lần gõ liên tiếp thành một `onChange` sau 500 ms. Cuộc gọi đang chờ được **đẩy đi ngay** khi ô mất focus (bấm Lưu / Nộp bài / chuyển ô) và khi Editor bị gỡ (rời trang); trước đây gõ rồi Lưu ngay thì chữ vừa gõ chưa vào payload.

## Editor soạn đề: loại câu (SPT-91)

`pages/exam-creation/Section.tsx` map `question.type` → component: `MultipleChoice`, `FillBlank`, `ErrorIdentify`, `FreeAnswer`, `ShortAnswer`
(`questions/ShortAnswer.tsx`, ghi đáp án vào `correctAnswer` — trường BE chấm trước). Loại câu không có trong map hiện thông báo "Chưa hỗ trợ sửa loại câu hỏi …", không làm trắng trang.

**Đáp án trắc nghiệm (SPT-157):** phương án giữ công thức (`<span data-latex>`) và ảnh (`<img>`), lọc bằng DOMPurify (cùng danh sách với `SafeHtml`); chỉ bỏ thẻ `<p>` và `&nbsp;` (`questions/answerHtml.ts`: `cleanAnswer`, `hasContent`). Phương án chỉ có công thức hoặc ảnh vẫn là có nội dung; chỉ phương án trống hẳn mới bị xoá. `addAnswer` tách "A. x B. y" chỉ trên phần chữ, không đụng thuộc tính `data-latex` hay URL ảnh. `Editor`: khi hộp thoại (Σ, ảnh, ký tự, bảng) đang mở, `onBlur` của nơi gọi không chạy, nên chữ đang gõ ở ô "Nhập đáp án..." và công thức chèn sau đó nằm chung một phương án. `emptyReason` (nhập Word) và cột "Tổng quan đề" cũng dùng `hasContent`.

## Bảng trong nội dung câu hỏi (SPT-93)

- `Editor` có extension bảng cho mọi biến thể; từ SPT-115 biến thể teacher có nút "Chèn bảng" và thanh sửa bảng. Học sinh không có công cụ bảng.
- Hiển thị: mọi `<table>` không có class (HTML của giáo viên) dùng luật cuối `ui.css`: viền mực 1,5px, padding 6×10, `th` đậm, cuộn ngang trong chính khung bảng (390px). Khi in thì bỏ cuộn. Bảng của app luôn có class (`vt-table`…) nên không bị ảnh hưởng.
- Mũi tên phản ứng là `span[data-latex]` nên `renderHTML` vẽ bằng KaTeX như mọi công thức.
- HTML Editor ghi ra có `<tbody>` và `<p>` trong ô (hợp đồng BE chỉ liệt kê table/tr/td/th): BE cần chấp nhận khi lưu.

## Quy tắc UI chung (SPT-91)

Rà soát và kết quả: `ra-soat-quy-tac-ui.md`. Điểm cần nhớ khi viết màn mới:
- Focus theo quy chuẩn DS-Focus (3 kiểu, token `--vt-focus-*`, xem `design-system.md`): ô nhập chỉ dày viền, còn lại vòng ngoài 2px; không tự đặt `outline` ở màn mới.
- `formatScore` bỏ số 0 thừa, tối đa 2 chữ số, dấu phẩy: 8,5 · 10 · 7,75. Không in số JS thô.
- Thanh công cụ Editor (`.tt-btn`) 44×44. `QuestionBlock` (tự luận) không còn thanh công cụ tự chế: truyền `editor`.
- Xoá câu/phần trong trình soạn đề phải qua `ConfirmDialog` (focus vào "Giữ lại").


SPT-99: ô "Số từ gợi ý" / "Độ dài mong muốn" và bộ đếm "n / max từ" của `Editor` đã bỏ ở mọi nơi (editor GV, import, màn làm bài HS). `data.max_words` / `max_chars` **vẫn được giữ trong dữ liệu** (`convertData`, đổi dạng câu ở import): BE xếp khối tự luận của ngân hàng Ngữ văn theo hai trường này.

| `BankPapers` / `PaperStructure` / `PaperImportResult` (Nguyên đề) | Màn ngân hàng `kind:'paper'`: `signature(sections)` và `diff()` so cấu trúc từng đề với đề đầu tiên của ngân hàng (BE chỉ trả `message`); `BankBlocks.QuestionView` có prop `plain` (chỉ tô xanh đáp án, không chữ). `CreateFromBank` (v3): một màn, chọn một ngân hàng + đề mẫu ở cột trái, sửa khung ngay trên tờ đề `ExamSheet` (`EditText` = chữ sửa tại chỗ xen chip số tự tính, `Line` = một dòng của tờ đề); ngân hàng nguyên đề không có khung, gửi không `layout`; theo khối thì gửi `layout` |

## Lời giải và nhận xét chấm (SPT-115)

- `pages/exam-creation/ExplanationField.tsx`: mục "Lời giải" thu gọn dưới mỗi câu (Editor teacher, tối đa 5.000 ký tự), ghi vào `data.explanation` của ý đầu của khối. Học sinh chỉ thấy sau khi nộp (BE).
- `my/SubmissionDetail.tsx`: nhận xét từng câu và nhận xét cả bài dùng Editor `compact`, tối đa 2.000 ký tự, không bắt buộc; quá giới hạn thì nút "Lưu điểm và nhận xét" khoá; "Bỏ qua" thoát không lưu. Nhận xét hiển thị cho học sinh (`ReviewPage`, `ResultPage`, `SubmissionDetail`) bằng `exam/TeacherNote` (thẻ tím, avatar GV; BE chưa trả tên giáo viên chấm nên ghi "Nhận xét của giáo viên"); nhận xét cũ dạng chữ thường mất xuống dòng.

## Trang chủ HS và chọn môn (SPT-135)

- `pages/hs/subjects.ts`: nhận diện 12 môn từ tên thư mục (`subjectKey`, bỏ dấu), tổ hợp A00/A01/B00/C00/D01, luật chọn 3–7 môn (`toggleSubject`, `applyCombo`, `comboPressed`, `comboBlocked`, `pickStatus`). Dùng ở Đăng ký bước 2 và Hồ sơ → Môn em thi.
- `pages/hs/SubjectPicker.tsx`: lưới chọn môn + chọn nhanh theo tổ hợp (+ `SubjectIcon`, `sjClass` cho màu/icon từng môn). Thanh nút (Lưu/Huỷ/Tạo tài khoản) truyền qua `children`.
- **Chọn nhiều tổ hợp (SPT-138):** tổ hợp bật/tắt độc lập. Bấm tổ hợp chưa sáng → CỘNG môn của nó vào lựa chọn; tổ hợp sáng khi đủ mọi môn của nó (nhiều tổ hợp sáng cùng lúc); bấm tổ hợp đang sáng → bỏ môn của nó, trừ môn còn thuộc tổ hợp sáng khác. Cộng mà vượt 7 môn thì không cộng: tổ hợp đó mờ (`aria-disabled="true"`, bấm không tác dụng) và hiện dòng "Tối đa 7 môn — bỏ bớt môn để thêm tổ hợp này." dưới hàng tổ hợp. Test: `subjects.test.ts`, `SubjectPicker.test.tsx`.
- `pages/student/homeLogic.ts`: logic thuần của trang chủ (lời chào theo giờ VN, trạng thái chuỗi done/keep/zero, dải 7 ngày, mức vòng điểm, thống kê theo môn, chia "đang luyện"/"thử sức thêm", toạ độ chuỗi chấm).
- `pages/student/home.css`: CSS port từ artboard (`c-*`, `bd*`, `sj*`, `ch-*`, `rg-*`, `mon-*`).
- `AuthFrame` có thêm `step` (thanh "Bước n/2") và `wide`.
- SPT-146: icon mới `IconTier(tier)` (5 bậc giải tuần) và `IconClock` ở `components/ui/icons.tsx`; UI giải tuần dùng chung Trang chủ và `/ranking` ở `pages/hs/leagueUi.tsx` (`TierBadge`, `TierStrip`, `MeCard`, `GroupList`, `JoinCard`, `LastWeekResult`).
