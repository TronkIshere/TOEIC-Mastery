# English 900 Study Lab

Ứng dụng học TOEIC Listening & Reading trên trình duyệt, dùng React, TypeScript, Vite, Tailwind CSS v4 và IndexedDB. Bản biên tập cục bộ dùng giáo trình và các câu hỏi có sẵn. Tiến độ, ghi chú, đáp án và lịch ôn được lưu trên thiết bị.

**Ngôn ngữ chính là tiếng Việt.** Giao diện, lý thuyết, lời giải và bản dịch dùng tiếng Việt. Câu hỏi, ví dụ, đoạn đọc và bài nghe TOEIC dùng tiếng Anh.

## Truy cập

- [Mở bản chạy cục bộ](http://localhost:5173/#/) sau khi khởi động ứng dụng.
- [GitHub Pages của TOEIC-Mastery](https://tronkishere.github.io/TOEIC-Mastery/) có giáo trình học công khai và bảng tiến độ nội dung. [Mở bài 3.5 Quá khứ đơn](https://tronkishere.github.io/TOEIC-Mastery/#/learn/3.5).
- [Mã nguồn trên GitHub](https://github.com/TronkIshere/TOEIC-Mastery).

## Nội dung trên website

| Khu vực | Tính năng |
|---|---|
| Trang chủ | Gợi ý hoạt động học, ví dụ phân tích câu, bài mẫu TOEIC, lịch ôn và kết quả gần đây. |
| Học theo chương | Mở 364 bài trên web, có mục tiêu, ví dụ song ngữ và phân tích lỗi. Tra 211 họ từ, nghe 5 đoạn minh họa 40B kèm lời thoại, đánh dấu bài và lưu tiến độ trên thiết bị. |
| Phân tích cấu trúc, luyện tập và kiểm tra | Xem chú giải từng cụm cho bảy mẫu mệnh đề, luyện chọn đáp án có lời giải riêng và làm bài kiểm tra có giới hạn thời gian tùy chọn. |
| Từ vựng và luyện đọc | Tra từ theo chủ đề, thẻ ôn từ có lịch nhắc và các đoạn đọc kèm câu hỏi. |
| Thi thử | Thư viện và trình làm bài theo giờ cho các đề đã qua kiểm định. |
| Sổ lỗi, thống kê và cài đặt | Ôn câu sai, ghi chú và xem độ chính xác lần đầu cùng kết quả trên các câu kiểm tra độc lập theo kỹ năng. Có lịch sử, cài đặt giao diện và sao lưu. |

## Ảnh chụp website

Các ảnh dưới đây được chụp trực tiếp từ giao diện tiếng Việt trên GitHub Pages.

![Trang chủ với lộ trình học và tiến độ](docs/screenshots/trang-chu.png)

![Mẫu SVOA với chú giải thành phần chỉ nơi chốn](docs/screenshots/phan-tich-cau.png)

![Hướng dẫn tự học và tài liệu luyện TOEIC](docs/screenshots/huong-dan-tu-hoc.png)

## Chạy cục bộ

Cần Node.js 24 và npm. Khởi động giao diện công khai và các phần hướng dẫn có sẵn bằng lệnh sau.

```sh
npm ci
npm run dev:public
```

Để mở giao diện học có dữ liệu biên tập như ảnh chụp, cần Python từ 3.11 và bộ dữ liệu cục bộ đã được cấp quyền:

```sh
npm ci
npm run dev
```

Lệnh dev nhập dữ liệu biên tập và in địa chỉ localhost. Mục **Nguồn** cho biết tình trạng của bộ nội dung. Các đề thi chưa đủ điều kiện được khóa.

```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium firefox
npm run test:e2e
npm run build
npm run audit:dist
npm run preview
```

`npm run build` tạo bản tĩnh trong `dist/` với ví dụ phân tích câu và hướng dẫn dùng bài mẫu TOEIC. Các chương, câu hỏi và đề thi được mở theo danh mục đã duyệt. Dùng `npm run build:authoring` để tạo bản biên tập riêng trong `dist-authoring/` phục vụ kiểm tra cục bộ.

Khi chạy cục bộ với bộ dữ liệu biên tập, `npm run test:e2e` tự tạo và kiểm thử bản tĩnh trong `dist-authoring/`.

## Kiểm định và phát hành

```sh
npm run content:validate
npm run content:audit
npm run content:split
npm run content:media-check
npm run content:publish
```

Các lệnh kiểm định ngưỡng chất lượng trả mã lỗi khi nội dung còn thiếu. Xem `.content-audit/content.md` hoặc JSON cùng thư mục để biết số thiếu theo chuyên đề và từng đề thi. Mã thành công của `content:validate` chỉ xác nhận cấu trúc seed. Hợp đồng bộ phát hành nằm trong [quyết định kỹ thuật](docs/decisions.md).

CI trên nhánh `master` kiểm thử ứng dụng bằng danh mục công khai. Workflow GitHub Pages triển khai giao diện cùng giáo trình trong `public/study/` theo mặc định. Lệnh `python tools/export_web_study.py` tạo lại gói học và danh sách checksum từ nội dung đã chọn. Chế độ `include_release` đọc `content/release/` từ kho nội dung riêng để kiểm định và xuất bản ngân hàng câu hỏi hoặc đề thi. Cấu hình `TOEIC_CONTENT_REPOSITORY`, `TOEIC_CONTENT_REF` và secret chỉ đọc `TOEIC_CONTENT_TOKEN` cho chế độ này. Đặt `VITE_BASE_PATH=/TOEIC-Mastery/` nếu build thủ công cho project site hoặc `/` cho site gốc. [Báo cáo triển khai](IMPLEMENTATION_REPORT.md)

Manifest `scope: "learning"` hỗ trợ đưa riêng các bài học đã duyệt lên website với `mocks: []`. Giữ các mục cha của bài học trong cây giáo trình. Mục cha dùng để điều hướng có thể đặt `hasLesson: false`. Mỗi nhóm bài tập trong manifest vẫn cần 200 câu luyện và 100 câu kiểm tra độc lập đã duyệt. Sổ duyệt dùng `contentSha256` để gắn xác nhận với nội dung cụ thể. Truyền danh sách các khối bài học, một mục từ, hoặc `[question, answer, stimulus]` vào hàm `review_digest` trong `tools/verify_release.py`. Dùng `null` nếu câu hỏi không có tư liệu đi kèm.

## Sao lưu tiến độ

Trong **Cài đặt**, xuất tệp JSON hoặc chọn bản có sẵn để xem số bản ghi trước khi hợp nhất. Nếu hai bản có cùng ID phiên nhưng nội dung khác nhau, bản hiện có trên thiết bị được giữ. Dữ liệu IndexedDB gắn với địa chỉ của ứng dụng. Khi chuyển trình duyệt, thiết bị hoặc tên miền, dùng bản sao lưu để chuyển tiến độ.

## Bộ dữ liệu biên tập cục bộ

Giáo trình nguồn, đáp án, câu hỏi nháp và tư liệu đang duyệt được lưu ngoài GitHub. Các đường dẫn trong phần này áp dụng sau khi đặt bộ dữ liệu cục bộ đã được cấp quyền vào thư mục dự án.

1. Giải nén toàn bộ archive vào repo dự án (hoặc thư mục `docs/seed-toeic/` trong repo đang có). Không chỉ tải riêng master prompt nếu muốn sử dụng ngân hàng câu hỏi cụ thể.
2. Mở Codex tại repo. Yêu cầu đọc `MASTER_PROMPT.md`, `QUESTION_BANK_REPORT.md`, `content/manifest.json` trước, sau đó đọc các pack theo module. Không paste 100 MB nội dung vào một phiên hội thoại.
3. Dùng `content/questions/*.jsonl` để import, `content/exams/*.json` để nhập đề nháp và `question-book/*.md` để đọc/hiệu đính toàn văn. Mỗi record có stem, choices, answer, rationale và rule. Không cần Codex tự tạo toàn bộ từ đầu.
4. Chạy `python tools/verify_seed.py` để kiểm tra cấu trúc dữ liệu gốc. Đây là kiểm tra schema/count/references, không chứng nhận ngữ pháp hay độ khó.
5. Thực hiện các giai đoạn, acceptance gates và Definition of Done trong master prompt. Tài nguyên chưa review không publish. Không đưa Word/Markdown draft/backup cá nhân/âm thanh thương mại ra `public/` mặc định.

## File quan trọng

| File | Mục đích |
|---|---|
| `MASTER_PROMPT.md` | Đặc tả sản phẩm, UI/UX, Tailwind, component, data, exam, GitHub Pages, quy trình Codex và toàn bộ cây giáo trình |
| `QUESTION_BANK_REPORT.md` | Kiểm kê cụ thể từng nhóm, duplicate, family, trạng thái draft |
| `content/source/` | Word hoàn thiện, bản trích lý thuyết, cấu trúc 383 headings, blocks và dữ liệu từ vựng |
| `content/questions/` | 93 pack, 300 record nháp/pack |
| `content/exams/` | 20 form 200 câu nháp, kèm văn bản và transcript/brief ảnh |
| `content/stimuli/practice-stimuli.jsonl` | Đoạn nghe/đọc và yêu cầu ảnh cho luyện theo Part |
| `question-book/` | 113 file Markdown chứa các câu cụ thể và giải thích |
| `tools/verify_seed.py` | Kiểm tra lại đếm câu, ID, đáp án, linkage, thứ tự câu và transcript option |

## Giới hạn quan trọng

Bộ nguồn gồm 27.900 bản ghi chuyên đề và 4.000 câu đề đang biên tập. Mục tiêu là 300 câu khác nhau đã duyệt ở mỗi nhóm và 20 đề độc lập có tư liệu nghe nhìn. GitHub Pages hiển thị giáo trình, tiến độ biên tập và số câu đã soạn của đề 01–02. Nội dung và tư liệu chấm điểm của hai đề chỉ mở sau khi hoàn thành kiểm định và xác nhận quyền công bố. [Tiến độ biên tập](docs/content-editorial-round.md)
