# Lộ trình nâng cấp cho mục tiêu TOEIC 900+

[Trang dự án](../README.md) · [Quy trình biên tập](content-editorial-round.md) · [Cấu trúc thi Listening & Reading](https://www.iibc-global.org/english/toeic/test/lr/about/format.html)

Mốc đối chiếu là bản `877d028`. Web có 93 chuyên đề, 610 câu bổ sung, 2.877 thẻ từ và 20 đề thi thử. Ưu tiên tiếp theo là giúp người học xử lý ngữ liệu mới trong thời gian thi và biết mình mất điểm ở đâu.

## Ưu tiên cao

| Hạng mục | Hiện trạng | Điều kiện hoàn thành |
| --- | --- | --- |
| 1. Part 6 luyện riêng | 101 đoạn, mỗi đoạn 1–3 câu. Cả 20 đề thi thử đã có nhóm 4 câu. | Mỗi đoạn có 4 câu, gồm dạng chọn câu hoàn chỉnh để điền vào văn bản. Giữ 50 đoạn luyện và 25 đoạn kiểm tra độc lập. |
| 2. Part 7 luyện riêng | Chỉ có bài đơn và đôi. Mỗi đề thi thử đã có 3 nhóm ba văn bản. | Cả phần luyện và kiểm tra đều có bài đơn, đôi và ba văn bản. Mỗi nhóm đôi hoặc ba có 5 câu, có câu cần đối chiếu thông tin giữa các văn bản và lời giải chỉ rõ dẫn chứng. |
| 3. Độ tự nhiên của Listening | Đã có âm thanh tổng hợp và 300 ảnh Part 1 độc lập. | Đa dạng giọng Mỹ, Anh, Úc và Canada. Nghe rà hội thoại Part 2–4, nhất là lượt đổi người nói, số, phủ định và cách diễn đạt gián tiếp. Đối chiếu bản ghi với lời thoại và đáp án. |
| 4. Thi riêng từng kỹ năng | Phòng thi thử chạy trọn đề. Luyện theo Part đã có sẵn. | Có thể chọn Listening 100 câu nghe liên tục hoặc Reading 100 câu trong 75 phút. Tách kết quả thi riêng khỏi lịch sử thi đủ 200 câu và đánh dấu đề đã tiếp xúc. |
| 5. Tốc độ làm bài | Kết quả có số câu đúng theo phần và Part. | Hiển thị thời gian thực làm từng Part, số câu bỏ trống và thời gian trung bình mỗi câu Reading. Tách thời gian nghe bắt buộc khỏi thời gian tự làm. |

## Ưu tiên tiếp theo

| Hạng mục | Điều kiện hoàn thành |
| --- | --- |
| 6. Đánh giá đầu vào và lộ trình | Dùng kết quả lần đầu trên đề chưa gặp để chọn kỹ năng yếu, gợi ý bài tuần tới và hẹn đánh giá lại. Chỉ hiển thị khoảng điểm dự đoán khi đã kiểm chứng cách quy đổi. Trước đó dùng số câu đúng trên 100 của từng kỹ năng. |
| 7. Nghe lại dẫn chứng | Sau khi nộp, bấm vào câu sai để nghe đoạn chứa thông tin quyết định đáp án, kèm lời thoại và bản dịch. Không cho tua lại trong khi thi. |
| 8. Paraphrase và bẫy nâng cao | Gom các câu có sẵn theo dạng diễn đạt lại, suy luận, điều kiện, phủ định và từ gây nhiễu. Lời giải chỉ ra cặp diễn đạt tương đương và lý do loại phương án dễ nhầm. |
| 9. Sổ lỗi | Bổ sung bộ lọc mã lỗi và xu hướng lỗi tái diễn bên cạnh lọc theo số lần sai. Cho đánh dấu đã khắc phục sau khi làm đúng câu mới cùng dạng và mở lại nếu sai tiếp. |

## Hiệu năng và khả năng mở rộng

Năm hạng mục dưới đây xuất phát từ việc đọc mã nguồn và kiểm tra bản build. Chưa có số đo tốc độ trên thiết bị thực. Ưu tiên dung lượng trước khi thêm audio, sau đó đo chi phí đọc lịch sử và tính thống kê. Nên tách phần thi khi triển khai chế độ thi riêng từng kỹ năng ở mục 4.

| Hạng mục | Việc cần làm | Cách kiểm chứng |
| --- | --- | --- |
| 10. Dung lượng bản build | Theo dõi dung lượng theo nhóm audio, ảnh và dữ liệu. Kiểm tra tệp trùng, tối ưu mã hóa và giữ tài nguyên mà phiên cũ còn dùng. | Chạy `npm run build` và `npm run audit:dist`. So sánh dung lượng trước và sau, kiểm tra phát âm thanh, mốc nghe và tải lại phiên cũ. |
| 11. Truy vấn IndexedDB | Trong [phần đọc lịch sử](../src/learning-stats.ts) và [bộ lọc câu đã gặp](../src/storage.ts), dùng chỉ mục hoặc bản ghi tóm tắt để tránh đọc toàn bộ phiên và sự kiện cho mỗi thao tác. | Đo số bản ghi đọc và thời gian mở Thống kê, lọc câu chưa gặp trên cùng bộ lịch sử. Đối chiếu danh sách câu và kết quả với cách tính cũ. |
| 12. Cập nhật Dashboard | Cập nhật số liệu của phiên vừa nộp và các chuyên đề liên quan. Giữ cách tính lại toàn bộ khi nhập bản sao lưu hoặc đặt lại dữ liệu. | So sánh với kết quả tính lại từ đầu sau khi nộp bài, làm lại, bỏ câu, nhập và xóa lịch sử. Không đếm trùng câu đã hoàn thành. |
| 13. Tách màn hình luyện và thi | Tách chọn bộ câu, trình làm bài, lời giải và kết quả trong [practice.tsx](../src/practice.tsx). Đưa phần lời giải dùng chung với Sổ lỗi vào `src/common/`. | Kiểm thử mở bài, tiếp tục phiên, nộp bài, xem kết quả và ôn lỗi. Kiểm tra Sổ lỗi có thể tải lời giải riêng mà không cần tải cả phòng thi. |
| 14. Cấu hình từng phần thi | Tính số câu và điểm theo Part có trong đề. Tập trung cấu hình thời lượng và thứ tự các phần, thay các phép cắt cố định tại câu 100 khi hiển thị kết quả. | Kiểm thử đề đủ 200 câu, đề chỉ nghe và đề chỉ đọc. Đồng hồ và mẫu số phải khớp với phần thi đã chọn. Kết quả đề cũ giữ nguyên. |

**Dung lượng bản build** `877d028` chiếm 735,56 MB, còn 14,44 MB trước ngưỡng 750 MB do [dự án đặt](../tools/content_pipeline.py). Đây là tổng dung lượng triển khai. Để đánh giá tốc độ mở trang, đo riêng lượng dữ liệu trình duyệt tải và thời gian đến khi có thể thao tác.

**Đo trước và sau thay đổi**

Trên cùng thiết bị và trình duyệt, thử với hồ sơ mới và hồ sơ có lịch sử dài. Ghi số phiên, số câu đã làm, thời gian mở Dashboard và thời gian từ lúc nộp đến khi thống kê cập nhật. Đo riêng lượt tải đầu và lượt mở lại có bộ nhớ đệm.

## Khi cập nhật ngân hàng

- Giữ 200 câu luyện và 100 câu kiểm tra mỗi chuyên đề. Không chia một nhóm nghe hoặc đọc giữa hai phần. Đối chiếu cả nội dung để phát hiện câu chỉ thay tên, ngày hoặc con số.
- Giữ khả năng chấm phiên cũ khi đổi câu. Kiểm tra tiến độ, Sổ lỗi và lời giải sau khi nộp.
- Khi hoàn thành một mục, chuyển mô tả tính năng sang [README](../README.md) và bỏ mục đó khỏi danh sách này.
