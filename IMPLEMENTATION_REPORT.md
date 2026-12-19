# TOEIC Mastery · Hiện trạng và việc còn thiếu

Đối chiếu đặc tả cục bộ `MASTER_PROMPT.md` với [danh mục tự học](public/study/manifest.json), dữ liệu từng bộ và các luồng đang chạy. [README](README.md) hướng dẫn người học. [Hồ sơ biên tập](docs/content-editorial-round.md) ghi cách xuất dữ liệu và truy vết nguồn.

## Phạm vi đã có

| Nội dung | Đã xác nhận |
| --- | --- |
| Giáo trình | 383 đề mục gồm 364 bài và 19 mục điều hướng. Có tìm kiếm, ví dụ, lưu dấu trang, đánh dấu hoàn thành và cập nhật thống kê. |
| Ngân hàng chính | 93 chuyên đề × 200 câu luyện và 100 câu kiểm tra. Tổng 18.600 câu luyện và 9.300 câu kiểm tra. Có lọc dạng câu, độ khó ước tính và câu chưa gặp. |
| Bộ bổ sung | 300 bài cấu trúc tương tác, 300 bài nghe theo sơ đồ và 10 câu minh họa. Hai bộ 300 câu có phần luyện và kiểm tra riêng. Bộ cấu trúc dùng lại ngữ liệu theo đúng phần của câu nguồn. |
| Thi thử | 20 đề có giờ, mỗi đề 100 câu nghe và 100 câu đọc. Sau khi nộp có điểm thô từng phần, từng Part, đáp án, phân tích lựa chọn, bản dịch, mã lỗi, mẹo và ví dụ. |
| Từ vựng | 2.877 thẻ trong 34 chủ đề, có IPA, từ loại hoặc nhóm kiến thức, ví dụ, 2.567 tệp phát âm dùng chung và TTS trên thiết bị. |
| Theo dõi | Mục tiêu hằng ngày, chuỗi ngày học, biểu đồ 7/14 ngày, lịch sử, sổ lỗi và ôn cách quãng. Tiến độ lưu theo trình duyệt, có sao lưu và nhập JSON. |

Tổng cộng **28.510 vị trí câu hỏi trong 96 bộ tự học** và **4.000 vị trí trong 20 đề**. Một ngữ liệu có thể đi cùng nhiều câu hỏi. Số lượng này không đo số tình huống độc lập hoặc mức độ bao phủ từng quy tắc.

## Việc còn thiếu theo thứ tự đề xuất

| Ưu tiên | Khoảng trống đã đối chiếu | Điều kiện hoàn thành |
| --- | --- | --- |
| 1 | **Chất lượng và tính độc lập của ngân hàng.** 20.887 câu trong 93 chuyên đề có nhãn dịch hỗ trợ. Một số câu dùng lại khung câu, ví dụ hoặc dẫn chứng. Bộ ôn ảnh đề dùng lại 120 ảnh của 20 đề. Bộ nghe mới sử dụng sơ đồ đồ vật. | Rà soát theo nhóm ngữ nghĩa giữa luyện, kiểm tra và đề. Ưu tiên câu có số, phủ định, điều kiện, phương án dễ gây tranh cãi. Bổ sung ảnh độc lập nếu dùng Part 1 để đo khả năng xử lý ảnh chưa gặp. Ghi kết quả duyệt theo phiên bản. |
| 2 | **Độ đa dạng bài luyện theo Part.** Trong [kho Part 7 riêng](public/study/questions/part-7.json), 298 câu dùng hai văn bản và 2 câu dùng một văn bản. Bộ ba văn bản đã có trong đề thi thử. Part 6 riêng chủ yếu có ba câu mỗi đoạn. | Bổ sung nhóm ba văn bản cho Part 7, nhóm bốn câu cho Part 6 và nhiều cách hỏi hơn cho Part 2–4. Phân biệt rõ bài rèn kỹ năng với bộ mô phỏng định dạng thi. |
| 3 | **Thi và chữa bài.** [Phòng thi](src/mocks.tsx) hiện mở trọn đề. [Kết quả](src/practice.tsx) chưa có điều khiển nghe lại đúng đoạn dẫn chứng của từng câu. | Cho làm riêng Listening hoặc Reading từ một đề. Ghi loại phiên, thời lượng và lượt làm lại. Chỉ cho phát lại đoạn nghe sau khi nộp. Tách biểu đồ kết quả thi trọn đề khỏi luyện chuyên đề. |
| 4 | **Luyện và ôn theo lỗi.** [Bộ chọn câu](src/practice.tsx) chọn theo thứ tự dữ liệu, chưa có trộn thứ tự có thể tái lập. [Sổ lỗi](src/progress.tsx) ưu tiên cùng mã nhưng có thể lấy câu khác trong cùng chuyên đề. | Cho chọn nhiều chủ đề, trộn theo nhóm và giữ thứ tự khi mở lại phiên. Phân biệt ôn đúng mã với luyện cùng chủ đề, thêm trạng thái đã khắc phục và lọc theo mã lỗi. |
| 5 | **Lộ trình và cấu trúc.** [Trang chủ](src/dashboard.tsx) tính ngày học từ thời điểm truy cập bài sớm nhất còn lưu. Các bước gợi ý cố định. [Bộ cấu trúc](tools/study_lab.py) có gán vai trò, xếp cụm và sửa trật tự. | Lưu ngày bắt đầu ổn định, bổ sung chẩn đoán đầu vào và đề xuất bài theo kết quả. Mở rộng bài tách cụm, nhận diện động từ hữu hạn và biến đổi câu giữ nghĩa. |

## Điều kiện phát hành đã duyệt

Trang tự học mở đủ 20 đề bằng `studyPlayable`. Các trường `approved` và `ready` thuộc quy trình phát hành có hồ sơ thẩm định. Kho cục bộ chưa có `content/release/`. Trước khi bật `include_release`, cần sổ duyệt theo phiên bản, đối chiếu quy tắc với nguồn Word, nghe rà IPA và bản ghi, kiểm tra mốc nghe, hình ảnh và hồ sơ quyền phân phối. Xem [quy định gói phát hành](docs/decisions.md#source-files-and-approved-release-layout).

## Cách kiểm tra lại

1. Đếm `topicIds` cho chỉ tiêu 93 chuyên đề và `skills` cho toàn bộ 96 bộ. Đối chiếu từng mã câu giữa `questions/` và `answers/`. Đếm câu thi thử riêng trong `mocks/`.
2. Chạy `npm run lint`, `npm test` và `python -B -m unittest discover -s tools -p 'test_*.py'`. Xem [quy trình CI](.github/workflows/validate.yml) để dựng và kiểm tra bản web công khai.
3. [Kiểm thử web](e2e/public.spec.ts) kiểm tra trạng thái học, số câu, các luồng luyện và kiểm tra, cùng hành vi khi thiếu nội dung. [Kiểm tra bản dựng](tools/content_pipeline.py) đối chiếu tệp, cấu trúc và mã băm. Cả hai bước đều cần được bổ sung bằng kiểm định nội dung của người biên tập.
