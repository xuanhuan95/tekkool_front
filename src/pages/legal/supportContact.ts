/**
 * Email / số điện thoại hỗ trợ (SPT-162). Đọc từ biến cấu hình lúc build, KHÔNG viết cứng:
 * hai giá trị này sẽ đổi. Thiếu biến thì trả chuỗi rỗng và chỗ hiển thị tự ẩn.
 * Đọc lúc gọi (không phải lúc nạp module) để test đặt được biến bằng vi.stubEnv.
 */
export function supportContact(): {email: string; phone: string} {
    return {
        email: (import.meta.env.VITE_SUPPORT_EMAIL || '').trim(),
        phone: (import.meta.env.VITE_SUPPORT_PHONE || '').trim(),
    };
}
