import type { LessonBrief } from '../lesson-brief';
import type { Block } from '../content';

export type PageInfo = {
  brief?: LessonBrief;
  title?: string; description?: string; canonical?: string;
  links?: { label: string; to: string }[]; blocks?: Block[];
};

export const pages: Record<string, [string, string]> = {
  '/': ['TOEIC Mastery', 'Tự học TOEIC Listening và Reading bằng tiếng Việt. Học ngữ pháp theo chương, ôn từ vựng, luyện câu hỏi theo chuyên đề và làm đề thi thử có tính giờ.'],
  '/learn': ['Giáo trình TOEIC theo chương', 'Tra cứu các thì, từ loại, cấu trúc câu và chiến thuật làm bài qua các bài học có ví dụ và bài tập áp dụng.'],
  '/structure': ['Phân tích cấu trúc câu', 'Nhận diện chủ ngữ, động từ, tân ngữ và bổ ngữ. Thực hành gán vai trò và sắp xếp cụm từ theo các mẫu câu tiếng Anh.'],
  '/practice': ['Luyện tập TOEIC theo chuyên đề', 'Chọn dạng câu, số câu và độ khó. Đọc lời giải tiếng Việt, bản dịch và ví dụ đối chiếu sau mỗi câu luyện.'],
  '/tests': ['Kiểm tra TOEIC theo chuyên đề', 'Đánh giá khả năng vận dụng ngữ pháp và từ vựng bằng bộ câu hỏi kiểm tra độc lập. Nhận kết quả sau khi nộp bài.'],
  '/skills/reading': ['Luyện đọc TOEIC Reading', 'Luyện hoàn thành câu, điền đoạn văn và đọc hiểu trong các phần 5, 6 và 7 của bài thi TOEIC.'],
  '/skills/listening': ['Luyện nghe TOEIC Listening', 'Luyện nghe mô tả hình, hỏi đáp, hội thoại và bài nói ngắn. Kiểm tra lại nội dung với lời giải và dẫn chứng.'],
  '/vocabulary': ['Từ vựng TOEIC theo chủ đề', 'Học từ vựng tiếng Anh qua phiên âm IPA, nghĩa tiếng Việt, ví dụ và phát âm. Dùng thẻ lật để tự kiểm tra trí nhớ.'],
  '/vocabulary/quiz': ['Kiểm tra từ đã thuộc', 'Trộn và kiểm tra những từ vựng bạn đã đánh dấu trên thiết bị này.'],
  '/mocks': ['Đề thi thử TOEIC Listening & Reading', 'Làm đề thi thử TOEIC có tính giờ. Xem số câu đúng từng phần nghe và đọc cùng lời giải sau khi nộp.'],
  '/sources': ['Nguồn tài liệu', 'Tìm hiểu giáo trình, phạm vi nội dung và hướng dẫn tự học của dự án độc lập English 900 Study Lab.'],
  '/session': ['Phiên học', 'Tiếp tục bài đang làm trên thiết bị này.'],
  '/exam': ['Phòng thi thử', 'Làm bài thi thử TOEIC có tính giờ.'],
  '/results': ['Kết quả buổi học', 'Xem điểm, đáp án và lời giải của phiên học.'],
  '/progress': ['Thống kê học tập', 'Xem hoạt động, tiến độ và lịch sử học tập của bạn.'],
  '/review': ['Sổ lỗi', 'Ôn lại những câu trả lời sai theo lịch ôn.'],
  '/settings': ['Cài đặt', 'Tùy chỉnh giao diện và quản lý dữ liệu học trên thiết bị.'],
  '/404': ['Không tìm thấy trang', 'Địa chỉ này không có trong giáo trình.'],
};
export const privatePages = new Set(['/session', '/results', '/exam', '/progress', '/review', '/settings', '/vocabulary/quiz', '/404', '/_error']);
