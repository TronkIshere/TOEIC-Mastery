# Báo cáo triển khai TOEIC Mastery

## Website công khai

[English 900 Study Lab](https://tronkishere.github.io/TOEIC-Mastery/) chạy React, TypeScript, Vite và Tailwind CSS v4 trên GitHub Pages. HashRouter giữ đường dẫn khi tải lại. IndexedDB lưu tiến độ, lịch sử, ghi chú, sổ lỗi và lịch ôn.

| Phần | Trạng thái |
| --- | --- |
| Giáo trình | 364 bài lý thuyết, 19 mục điều hướng, 728 ví dụ song ngữ, 211 họ từ và 5 đoạn nghe minh họa. |
| Tự học | 74 câu trong 12 nhóm. Bộ web tái sử dụng 52 câu đã được viết lại toàn bộ, kèm 22 mẫu cấu trúc, nghe và đọc. |
| Thẻ từ | 36 thẻ thuộc 18 chủ đề, có nghĩa và ví dụ dùng trong công việc. |
| Đề 01 và 02 | Mỗi đề đã biên soạn 200 câu và có bản thu cho các nhóm Nghe. Website hiển thị trạng thái rà soát. |
| Đề 03–20 | Có dữ liệu nguồn để tiếp tục biên tập. Cần hoàn thiện câu hỏi, tính độc lập và tư liệu từng đề. |

Bản tự học gồm các bộ luyện và bộ tự kiểm tra riêng. Thống kê dùng số câu đúng của phiên. Các đề thi đầy đủ cần cổng duyệt riêng trước khi mở làm bài theo giờ.

## Lỗi tải mô-đun

Các màn hình lớn được tải theo tuyến. Khi không tải được mô-đun, ứng dụng thử lấy bản mới một lần và giữ tuyến hiện tại. Nếu lỗi còn xảy ra, thông báo có nút tải lại. Phòng thi dùng thao tác khôi phục có chủ đích để tránh việc tự tải lại cắt ngang phần Nghe.

## Kho biên tập và phát hành

Word gốc, các sách câu hỏi, dữ liệu phát sinh của đợt duyệt và các tư liệu thi thử được lưu ở kho cục bộ. Lệnh `npm run content:import` dựng bản xem trước. `python tools/export_web_study.py` chọn nội dung phục vụ tự học, xuất các gói câu hỏi và lời giải riêng, rồi ghi checksum cho bản tĩnh. Đầu ra của các lượt build và xem trước cũ có thể tạo lại từ kho biên tập.

Bản phát hành chính thức dùng `content/release/`. Sổ duyệt phải gắn người duyệt và kết quả với phiên bản nội dung. Cổng xuất bản còn kiểm đối chiếu giữa nhóm luyện và nhóm kiểm tra, cấu trúc từng đề, cue, thời lượng và quyền phân phối nghe nhìn. Lượt xác thực schema hoặc checksum chỉ xác nhận cấu trúc và tệp tương ứng.

## Công cụ

- `npm run dev:public` chạy gói tự học.
- `npm run dev` chạy bản xem trước với kho biên tập cục bộ.
- `npm run content:validate` kiểm cấu trúc nguồn và ghi báo cáo ở `.content-audit/`.
- `npm run audit:dist` kiểm bản dựng, đường dẫn và checksum.
- `deploy.yml` triển khai từ `master`. Input `include_release` dành cho đợt có bộ nội dung đã duyệt.

[Kiến trúc và dữ liệu](docs/decisions.md) · [Ghi chép biên tập](docs/content-editorial-round.md) · [Lịch sử triển khai](https://github.com/TronkIshere/TOEIC-Mastery/actions/workflows/deploy.yml)
