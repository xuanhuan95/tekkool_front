// Nội dung hai trang pháp lý, chép từng chữ từ design/legal/{terms,privacy}.md (SPT-162).
// Dấu trong chuỗi: **đậm**, [chữ](/đường-dẫn). {email} lấy từ VITE_SUPPORT_EMAIL (xem supportContact.ts).
export type LegalBlock =
    | {h2: string} | {p: string} | {sub: string} | {ul: string[]} | {ol: string[]}
    | {table: {head: string[]; rows: string[][]}};
export interface LegalDoc {title: string; updated?: string; blocks: LegalBlock[]}

export const TERMS: LegalDoc = {
  title: "Điều khoản sử dụng",
  updated: "Cập nhật lần cuối: 04/12/2026",
  blocks: [
 {
  "h2": "1. Chúng tôi là ai"
 },
 {
  "p": "viettestpro.vn do **CÔNG TY TNHH VIET TEST PRO** (VIETTESTPRO) vận hành."
 },
 {
  "ul": [
   "Mã số thuế: 0111620062",
   "Địa chỉ: Số 70, ngõ 1, tổ dân phố Phú Minh, Phường Đông Ngạc, Thành phố Hà Nội",
   "Người đại diện theo pháp luật: Nguyễn Trần Diệu Anh"
  ]
 },
 {
  "p": "Liên hệ: [Liên hệ hỗ trợ](/contact)."
 },
 {
  "h2": "2. Dịch vụ"
 },
 {
  "p": "viettestpro.vn là trang luyện thi thử kỳ thi Đánh giá năng lực:"
 },
 {
  "ul": [
   "làm đề thi thử theo môn và xem điểm, đáp án, lời giải sau khi nộp;",
   "được giáo viên chấm và nhận xét phần tự luận;",
   "xem lịch sử làm bài và tham gia bảng xếp hạng theo tuần."
  ]
 },
 {
  "p": "Đề trên trang chỉ để **luyện tập**. VIETTESTPRO không phải đơn vị tổ chức kỳ thi Đánh giá năng lực. Điểm thi thử không có giá trị chính thức và không bảo đảm kết quả kỳ thi thật."
 },
 {
  "h2": "3. Tài khoản"
 },
 {
  "ul": [
   "Bạn tạo tài khoản bằng họ tên, email, mật khẩu của chính mình hoặc bằng tài khoản Google, rồi chọn các môn bạn thi.",
   "Bạn tự giữ mật khẩu. Mọi thao tác dưới tài khoản của bạn được tính là của bạn.",
   "**Mỗi tài khoản chỉ đăng nhập được ở một nơi.** Đăng nhập ở máy mới thì máy cũ tự đăng xuất; lượt đang làm dở được làm tiếp ở máy mới.",
   "Không cho người khác mượn hoặc dùng chung tài khoản.",
   "Tài khoản giáo viên do VIETTESTPRO cấp, không tự đăng ký.",
   "Nếu bạn vi phạm điều khoản (ví dụ dùng chung tài khoản, phá hoại hệ thống, đăng nội dung trái phép), chúng tôi có thể khoá tài khoản và báo cho bạn qua email khi có thể."
  ]
 },
 {
  "h2": "4. Người dùng dưới 18 tuổi"
 },
 {
  "p": "Nếu bạn **dưới 18 tuổi**, hãy đọc các điều khoản này cùng cha mẹ hoặc người giám hộ. Muốn mua gói, bạn cần được cha mẹ hoặc người giám hộ đồng ý."
 },
 {
  "p": "Nếu bạn **dưới 16 tuổi**, cha mẹ hoặc người giám hộ cần đồng ý cho chúng tôi xử lý dữ liệu cá nhân của bạn. Chi tiết ở [Chính sách bảo mật](/privacy)."
 },
 {
  "h2": "5. Gói thi và lượt làm đề"
 },
 {
  "ul": [
   "Bạn mua gói để có **lượt làm đề**. Mỗi lần bắt đầu một đề trừ 1 lượt.",
   "**Lượt không hết hạn.**",
   "Giá và số lượt của từng gói hiển thị ở trang Gói thi tại thời điểm mua. Đơn đã mua giữ nguyên giá và số lượt lúc mua.",
   "Bấm \"Làm lại\" một đề đang làm dở: bài dở được nộp và chấm với các câu đã làm, rồi hệ thống mở lượt mới và trừ thêm 1 lượt.",
   "Khi trang bảo trì, các lượt đang mở bị huỷ và **được trả lại**, bạn làm lại đề đó từ đầu."
  ]
 },
 {
  "h2": "6. Thanh toán"
 },
 {
  "ul": [
   "Thanh toán qua cổng **SePay**. VIETTESTPRO không nhận và không lưu số thẻ hay mật khẩu ngân hàng của bạn.",
   "Lượt được cộng sau khi SePay xác nhận đã nhận đủ tiền.",
   "Mỗi đơn có một mã đơn (bắt đầu bằng \"TK\"). Khi cần hỗ trợ về thanh toán, hãy gửi kèm mã đơn.",
   "Tiền đã bị trừ mà chưa thấy lượt: hãy liên hệ hỗ trợ. Chúng tôi đối soát với SePay và cộng lượt nếu đúng."
  ]
 },
 {
  "h2": "7. Hoàn tiền"
 },
 {
  "ol": [
   "**Gói chưa dùng lượt nào,** yêu cầu trong 7 ngày kể từ ngày mua: hoàn 100%.",
   "**Thanh toán trùng:** hoàn khoản bị trừ trùng.",
   "**Lỗi hệ thống làm mất lượt:** cộng bù lượt."
  ]
 },
 {
  "p": "Gói đã dùng lượt không được hoàn tiền. Gửi yêu cầu qua [Liên hệ hỗ trợ](/contact) kèm mã đơn. Tiền được chuyển khoản về tài khoản đã thanh toán, trong 7 ngày làm việc kể từ khi xác nhận yêu cầu."
 },
 {
  "h2": "8. Nội dung đề thi"
 },
 {
  "ul": [
   "Đề thi, đáp án, lời giải và giao diện trang thuộc quyền của VIETTESTPRO hoặc của tác giả đã cho phép chúng tôi sử dụng.",
   "Bạn chỉ được dùng cho việc học của cá nhân. Không sao chép, chụp lại để bán, đăng lại hoặc chia sẻ đề thi ra ngoài."
  ]
 },
 {
  "h2": "9. Bài làm của bạn"
 },
 {
  "ul": [
   "Bài làm và ảnh bài viết tay vẫn là của bạn.",
   "Khi nộp bài, bạn đồng ý cho giáo viên phụ trách đề xem bài để chấm và nhận xét.",
   "Ảnh tải lên chỉ được là bài làm của chính bạn. Không tải lên nội dung không liên quan, phản cảm hoặc vi phạm pháp luật."
  ]
 },
 {
  "h2": "10. Bảng xếp hạng"
 },
 {
  "ul": [
   "Bảng xếp hạng hiện **tên hiển thị**, bậc và điểm tuần của bạn cho các học sinh khác trong cùng nhóm.",
   "Bạn đổi được tên hiển thị trong trang Tài khoản."
  ]
 },
 {
  "h2": "11. Những việc không được làm"
 },
 {
  "ul": [
   "Tìm cách truy cập trái phép, dò quét, tấn công hoặc làm quá tải hệ thống.",
   "Dùng công cụ tự động để làm bài, tải đề hàng loạt hoặc gian lận điểm và lượt.",
   "Giả mạo người khác hoặc dùng thông tin của người khác."
  ]
 },
 {
  "h2": "12. Trách nhiệm của chúng tôi"
 },
 {
  "ul": [
   "Trang có thể tạm dừng để bảo trì hoặc gặp sự cố ngoài ý muốn.",
   "Đề có sai sót thì chúng tôi sửa ngay khi phát hiện. Bạn báo lỗi qua trang [Liên hệ hỗ trợ](/contact)."
  ]
 },
 {
  "h2": "13. Thay đổi điều khoản"
 },
 {
  "p": "Khi thay đổi điều khoản, chúng tôi cập nhật ngày ở đầu trang. Thay đổi quan trọng được báo trên trang hoặc qua email trước khi áp dụng."
 },
 {
  "h2": "14. Luật áp dụng"
 },
 {
  "p": "Các điều khoản này theo pháp luật Việt Nam. Tranh chấp được ưu tiên giải quyết bằng thương lượng; không thành thì do cơ quan có thẩm quyền giải quyết."
 }
],
};

export const PRIVACY: LegalDoc = {
  title: "Chính sách bảo mật",
  updated: "Cập nhật lần cuối: 04/12/2026",
  blocks: [
 {
  "p": "Chính sách này áp dụng cho dữ liệu do **CÔNG TY TNHH VIET TEST PRO** (MST 0111620062) thu thập và xử lý trên viettestpro.vn."
 },
 {
  "h2": "1. Dữ liệu chúng tôi thu"
 },
 {
  "sub": "Khi bạn tạo tài khoản"
 },
 {
  "ul": [
   "Họ tên (cũng là tên hiển thị) và email.",
   "Mật khẩu, nếu bạn tạo tài khoản bằng email.",
   "Nếu bạn đăng nhập bằng Google: tên, email và mã định danh tài khoản Google do Google gửi. Chúng tôi không nhận mật khẩu Google.",
   "Các môn bạn thi."
  ]
 },
 {
  "sub": "Khi bạn làm bài"
 },
 {
  "ul": [
   "Đáp án bạn chọn hoặc gõ.",
   "Ảnh bài viết tay ở câu tự luận, tối đa 3 ảnh mỗi câu.",
   "Điểm, thời gian làm bài, nhận xét và dấu chấm của giáo viên trên ảnh.",
   "Số lượt còn lại, chuỗi ngày luyện, bậc và điểm trên bảng xếp hạng tuần."
  ]
 },
 {
  "sub": "Khi bạn mua gói"
 },
 {
  "ul": [
   "Đơn mua: mã đơn, tên gói, số lượt, số tiền, trạng thái và thời điểm thanh toán.",
   "Thông tin giao dịch do SePay gửi về: mã giao dịch, số tiền, trạng thái.",
   "Chúng tôi **không** nhận số thẻ, số tài khoản đăng nhập hay mật khẩu ngân hàng của bạn."
  ]
 },
 {
  "sub": "Khi bạn dùng trang"
 },
 {
  "ul": [
   "Thời điểm đăng nhập gần nhất.",
   "Mã đăng nhập, lưu trong trình duyệt của bạn.",
   "Nhật ký kỹ thuật của máy chủ (địa chỉ IP, thời điểm truy cập)."
  ]
 },
 {
  "p": "Chúng tôi **không** dùng cookie quảng cáo hay công cụ theo dõi hành vi, và không bán dữ liệu của bạn."
 },
 {
  "h2": "2. Mục đích sử dụng"
 },
 {
  "ul": [
   "Tạo và duy trì tài khoản, cho bạn đăng nhập bằng mật khẩu hoặc Google.",
   "Cho bạn làm đề, chấm điểm, cho giáo viên chấm tự luận và gửi kết quả cho bạn.",
   "Hiện bảng xếp hạng tuần và chuỗi ngày luyện.",
   "Xử lý thanh toán, cộng lượt, đối soát và giải quyết khiếu nại về tiền.",
   "Gửi email cần thiết: bài đã được chấm, thanh toán thành công, thông báo về tài khoản. Chúng tôi không gửi email quảng cáo khi chưa có sự đồng ý của bạn.",
   "Bảo vệ hệ thống: chống dùng chung tài khoản, phát hiện lỗi và truy cập trái phép."
  ]
 },
 {
  "h2": "3. Ai được xem dữ liệu của bạn"
 },
 {
  "ul": [
   "**Bạn:** toàn bộ tài khoản, bài làm, lịch sử mua gói của mình.",
   "**Giáo viên:** chỉ bài làm, ảnh bài viết tay và điểm của học sinh ở những đề giáo viên đó soạn, để chấm và nhận xét.",
   "**Học sinh khác:** chỉ tên hiển thị, bậc và điểm tuần của bạn trên bảng xếp hạng nhóm.",
   "**Quản trị viên VIETTESTPRO:** thông tin tài khoản và giao dịch, để hỗ trợ, đối soát và vận hành."
  ]
 },
 {
  "h2": "4. Bên thứ ba cùng xử lý dữ liệu"
 },
 {
  "table": {
   "head": [
    "Bên thứ ba",
    "Việc",
    "Dữ liệu nhận"
   ],
   "rows": [
    [
     "Google",
     "Đăng nhập bằng Google (khi bạn chọn)",
     "Google xác nhận bạn đăng nhập và gửi cho chúng tôi tên, email, mã định danh tài khoản"
    ],
    [
     "SePay",
     "Cổng thanh toán",
     "Mã đơn, số tiền"
    ],
    [
     "Brevo",
     "Gửi email",
     "Email, tên, nội dung thông báo"
    ],
    [
     "Cloudflare",
     "Chặn đăng ký tự động (bot)",
     "Địa chỉ IP và thông tin trình duyệt khi bạn đăng ký"
    ],
    [
     "Sentry",
     "Báo lỗi kỹ thuật",
     "Thông tin lỗi của trang. Không gửi tên, email, mật khẩu, bài làm hay địa chỉ IP"
    ],
    [
     "Google Fonts",
     "Tải phông chữ cho trang",
     "Trình duyệt của bạn gửi địa chỉ IP tới Google khi tải phông"
    ],
    [
     "Nhà cung cấp dịch vụ máy chủ đám mây",
     "Lưu trữ máy chủ và cơ sở dữ liệu",
     "Toàn bộ dữ liệu ở mục 1, lưu tại Việt Nam"
    ]
   ]
  }
 },
 {
  "p": "Dữ liệu của bạn được lưu tại Việt Nam. Google, Google Fonts, Brevo, Sentry và Cloudflare xử lý dữ liệu ở nước ngoài, và chỉ nhận phần tối thiểu cần cho từng việc như bảng trên. Chúng tôi thực hiện thủ tục chuyển dữ liệu ra nước ngoài theo quy định của pháp luật."
 },
 {
  "p": "Chúng tôi chỉ cung cấp dữ liệu cho cơ quan nhà nước khi pháp luật yêu cầu."
 },
 {
  "h2": "5. Thời gian lưu giữ"
 },
 {
  "ul": [
   "**Tài khoản, bài làm, điểm:** giữ trong thời gian bạn còn dùng tài khoản. Khi bạn yêu cầu xoá tài khoản, chúng tôi xoá hoặc ẩn danh trong 30 ngày.",
   "**Dữ liệu thanh toán:** chỉ đánh dấu đã xoá, không xoá hẳn; giữ theo thời hạn pháp luật về kế toán và thuế yêu cầu, để đối soát và giải quyết tranh chấp.",
   "**Nhật ký kỹ thuật:** giữ 90 ngày."
  ]
 },
 {
  "h2": "6. Bảo vệ dữ liệu"
 },
 {
  "ul": [
   "Mật khẩu được mã hoá một chiều trước khi lưu. Trang chạy qua kết nối mã hoá (HTTPS).",
   "Mỗi vai trò chỉ xem được phần dữ liệu nêu ở mục 3.",
   "Mỗi tài khoản chỉ đăng nhập ở một nơi.",
   "Dữ liệu được sao lưu định kỳ.",
   "Nếu xảy ra sự cố lộ dữ liệu, chúng tôi báo cho bạn và cho cơ quan có thẩm quyền theo quy định."
  ]
 },
 {
  "h2": "7. Quyền của bạn"
 },
 {
  "p": "Bạn có quyền:"
 },
 {
  "ul": [
   "biết dữ liệu nào đang được xử lý, và đồng ý hoặc không đồng ý;",
   "xem và nhận bản sao dữ liệu của mình;",
   "sửa dữ liệu sai: đổi tên hiển thị và môn thi ngay trong trang Tài khoản;",
   "rút lại sự đồng ý, yêu cầu xoá hoặc hạn chế xử lý dữ liệu;",
   "phản đối việc xử lý, khiếu nại, tố cáo và yêu cầu bồi thường theo quy định."
  ]
 },
 {
  "p": "Gửi yêu cầu tới {email} từ email đăng ký tài khoản. Chúng tôi trả lời trong thời hạn pháp luật quy định."
 },
 {
  "p": "Nếu bạn rút lại sự đồng ý hoặc xoá tài khoản, bạn không dùng được dịch vụ nữa và lượt chưa dùng sẽ mất, trừ các trường hợp hoàn tiền ở [Điều khoản sử dụng](/terms)."
 },
 {
  "h2": "8. Trẻ em và người chưa thành niên"
 },
 {
  "ul": [
   "Người dùng **dưới 16 tuổi** cần có sự đồng ý của cha mẹ hoặc người giám hộ trước khi tạo tài khoản. Từ đủ 7 tuổi, cần cả sự đồng ý của chính bạn.",
   "Người dùng từ 16 đến dưới 18 tuổi nên đọc chính sách này cùng cha mẹ hoặc người giám hộ.",
   "Cha mẹ hoặc người giám hộ có thể liên hệ với chúng tôi để xem, sửa hoặc xoá dữ liệu của con."
  ]
 },
 {
  "h2": "9. Thay đổi chính sách"
 },
 {
  "p": "Khi thay đổi chính sách, chúng tôi cập nhật ngày ở đầu trang. Thay đổi quan trọng được báo trên trang hoặc qua email."
 }
],
};

