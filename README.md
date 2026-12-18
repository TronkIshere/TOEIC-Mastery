# TOEIC Mastery

English 900 Study Lab là ứng dụng tự học TOEIC Listening & Reading bằng tiếng Việt. Tiến độ, dấu trang, sổ lỗi và lịch ôn được lưu trên trình duyệt bằng IndexedDB.

[Mở website](https://tronkishere.github.io/TOEIC-Mastery/) · [Bài 3.5 Quá khứ đơn](https://tronkishere.github.io/TOEIC-Mastery/#/learn/3.5) · [Tiến độ đề thi thử](https://tronkishere.github.io/TOEIC-Mastery/#/mocks)

## Học trên web

| Khu vực | Nội dung khả dụng |
| --- | --- |
| Học theo chương | 364 bài trong 5 phần, 728 ví dụ song ngữ, dòng thời gian 12 thì, sơ đồ mẫu câu, 211 họ từ và 5 đoạn nghe minh họa. |
| Luyện tập và tự kiểm tra | 14.524 câu ở 92 bộ học, bao phủ 91/93 chuyên đề nguồn. 48 chuyên đề có đủ 200 câu luyện và 100 câu kiểm tra riêng. Bản công khai cho chọn **Toàn bộ** số câu của từng bộ và làm lại bài tự kiểm tra. |
| Luyện nghe và đọc | Mẫu nghe Part 2–3 có transcript và mẫu đọc Part 6–7 có dẫn chứng. |
| Từ vựng | 2.877 mục từ Word trong 34 chủ đề, đánh số từ 1. Có tìm kiếm, đánh dấu và lịch ôn. |
| Tiến độ | Trang chủ hiển thị phần nội dung đã mở. Thống kê hiển thị kết quả tự học và phiên đã lưu trên thiết bị. |
| Thi thử | 20 đề luyện có giờ với 200 câu mỗi đề, audio Listening, 75 phút Reading và chấm theo số câu đúng. |

## Ảnh website

Ảnh chụp trên GitHub Pages ngày 17/12/2026.

![Trang chủ với mục Tiến độ nội dung](docs/screenshots/trang-chu.png)

![Bài 3.5 Quá khứ đơn với dòng thời gian và so sánh với hiện tại hoàn thành](docs/screenshots/qua-khu-don.png)

![Chú giải từng thành phần của mẫu SVOA](docs/screenshots/phan-tich-cau.png)

## Chạy dự án

Sử dụng Node.js 24. Bản web chạy trực tiếp từ dữ liệu đã commit trong `public/study/`.

```sh
npm ci
npm run dev:public
```

`npm run build` tạo website trong `dist/`. Khi build cho GitHub Pages, đặt `VITE_BASE_PATH=/TOEIC-Mastery/`. Lệnh `npm run audit:dist` kiểm tra đường dẫn, checksum và các tệp được phép phân phối.

Chạy `npm run dev` để làm Đề 03 và 04 trên [web nội bộ](http://localhost:5173/#/mocks) khi kho biên tập có gói bàn giao v1. Mở đề, kiểm tra tài nguyên, phát mẫu âm lượng rồi bắt đầu thi. Kết quả được lưu dưới dạng phiên nội bộ trong trình duyệt.

## Nội dung và triển khai

- **Bản tự học công khai.** `public/study/` chứa giáo trình, bài luyện được chọn, thẻ từ và audio minh họa. Chạy `python tools/export_web_study.py` với kho biên tập để tạo lại gói và checksum. Kết quả này dùng để theo dõi tự học.
- **Kho biên tập.** Tài liệu Word, ngân hàng câu hỏi nguồn, các đề đang rà soát và tư liệu gốc nằm trong `content/` và `question-book/` cục bộ. Với bộ nguồn đã cấp quyền, `npm run dev` tạo bản xem trước dưới `.authoring/`. Hai tệp đặc tả và kiểm kê gốc là `MASTER_PROMPT.md` và `QUESTION_BANK_REPORT.md`.
- **Đề thi và bộ nội dung đã duyệt.** `npm run content:validate` kiểm cấu trúc nguồn. `npm run content:publish` dùng bộ hồ sơ `content/release/`, đối chiếu đáp án, nhóm câu, bản thu và quyền. Báo cáo nội bộ nằm trong `.content-audit/`. [Quyết định kỹ thuật](docs/decisions.md)
- **GitHub Pages.** Workflow `deploy.yml` triển khai từ `master`. Input `include_release` dùng khi đã có gói nội dung duyệt trong kho riêng. Workflow mặc định đưa gói tự học trên web lên Pages. [Workflow triển khai](.github/workflows/deploy.yml)

## Lưu tiến độ và tải lại

Trong **Cài đặt**, dùng tệp sao lưu JSON để chuyển tiến độ sang trình duyệt hoặc thiết bị khác. Khi tệp JavaScript của màn hình gặp lỗi tải, website thử tải lại một lần ngoài phòng thi. Bạn cũng có thể dùng nút **Thử lại** trên thông báo. Tiến độ đã lưu trên thiết bị vẫn có thể mở lại.

[Báo cáo triển khai](IMPLEMENTATION_REPORT.md) · [Ghi chép biên tập](docs/content-editorial-round.md)
