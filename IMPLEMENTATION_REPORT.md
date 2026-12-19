# Báo cáo triển khai TOEIC Mastery

## Website công khai

[English 900 Study Lab](https://tronkishere.github.io/TOEIC-Mastery/) chạy React, TypeScript, Vite và Tailwind CSS v4 trên GitHub Pages. HashRouter giữ đường dẫn khi tải lại. IndexedDB lưu tiến độ, lịch sử, ghi chú, sổ lỗi và lịch ôn.

| Phần | Trạng thái |
| --- | --- |
| Giáo trình | 364 bài lý thuyết, 19 mục điều hướng, 728 ví dụ song ngữ, 211 họ từ và 5 đoạn nghe minh họa. |
| Tự học | 93 chuyên đề, 18.600 câu luyện và 9.300 câu kiểm tra. Câu cùng ngữ liệu được giữ chung khi chọn bộ. |
| Bài bổ sung | 300 bài gán vai trò, xếp cụm và sửa trật tự, 300 bài nghe hình minh họa độc lập, 10 câu mẫu. Tổng 28.510 lượt câu trong 96 bộ, có dùng lại ngữ liệu cấu trúc. |
| Thẻ từ | 2.877 thẻ, 34 chủ đề, IPA, từ loại, ví dụ, 2.567 tệp giọng đọc và TTS trên thiết bị. |
| Đề 01–20 | Mở đầy đủ 20 đề luyện có giờ trên GitHub Pages. Mỗi đề có 100 câu nghe, 100 câu đọc. Mỗi lời giải có bản dịch, lý do, mẹo, mã lỗi và ví dụ đối chiếu. |
| Tiến độ | Trạng thái đã học và dấu trang độc lập. Trang Thống kê có biểu đồ tròn, cột, đường và thanh theo kỹ năng. Sổ lỗi cho ôn bằng câu mới, có lịch giãn cách. |

Bản tự học công khai dùng `studyPlayable`. Trạng thái `ready` và số `approved` dành cho hồ sơ phát hành đã qua thẩm định riêng. Ảnh chụp và liên kết trực tiếp nằm trong [README](README.md).

Đường dẫn tới bản nghe, cue, ảnh, đồ họa và dữ liệu biên tập của hai đề nằm trong [hồ sơ bộ mẫu nghiệm thu nội bộ](docs/content-editorial-round.md#bộ-mẫu-nghiệm-thu-nội-bộ-đề-01-và-02).

Đề 03 và 04 dùng dữ liệu từ tệp bàn giao `TOEIC-Mastery-MOCKS-03-20-CONTENT.md`. Chi tiết phần biên soạn bổ sung và đường dẫn tải gói nội bộ nằm trong [hồ sơ Đề 03 và 04](docs/content-editorial-round.md#gói-nội-bộ-đề-03-và-04).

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
