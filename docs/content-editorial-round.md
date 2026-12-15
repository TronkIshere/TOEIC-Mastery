# Đợt biên tập bổ sung

Tất cả câu và tư liệu trong đợt này ở khu vực biên tập. Cổng phát hành vẫn yêu cầu duyệt nội dung, bằng chứng quyền và kiểm định độc lập trước khi mở đề.

## Câu hỏi và phân luồng

- Trung tâm đợt này là 21 bản sửa ở ba nhóm **Quá khứ đơn**, **Mạo từ** và **Động từ theo sau bởi V-ing hoặc to V**. Các bản sửa giữ mã câu gốc, có lời giải cho từng lựa chọn và ghi tham chiếu. Tổng cộng có 26 bản sửa cục bộ tính cả năm bản trước đó.
- Hồ sơ Part 2 trong bộ dữ liệu cục bộ có một câu Q7 thay thế cho mỗi đề. Các câu có hai người nói, ba lựa chọn, bản dịch, bằng chứng và lý do chấm riêng.
- Đề 01 có thêm một câu ảnh Part 1 và cụm ba câu Part 3. Câu nhìn bảng ở Part 3 yêu cầu giao đồng thời hai kiện, loại giờ trước khi xe quay về và chọn lượt sớm nhất còn đủ hai xe đẩy.
- Sau khi thay 24 vị trí trong đồ thị mô phỏng, các vị trí mới đều tách khỏi những nhóm có dấu vết trùng với đề khác hoặc ngân hàng chuyên đề theo kiểm tra hiện tại. Các vị trí nháp còn lại vẫn cần xem xét. `.content-audit/editorial-worklist.json` liệt kê cụm cần duyệt trong cả 93 nhóm và các câu còn chung cụm của từng đề.

## Tư liệu

Hai mươi tệp Part 2 và hai tệp âm thanh của đề 01 được tạo từ kịch bản mới bằng Piper và giọng LibriTTS-R. Công cụ kiểm checksum, kích thước, thứ tự cue, thời lượng giải mã, mức tín hiệu ở từng câu nói và khoảng lặng trả lời. Các manifest dưới `content/editorial/media/` trong bộ dữ liệu cục bộ ghi phiên bản mô hình, nguồn và checksum. Lượt nghe duyệt của biên tập viên và xác nhận quyền phát hành đang chờ. [Thẻ mô hình](https://huggingface.co/rhasspy/piper-voices/blob/3ec800d/en/en_US/libritts_r/medium/MODEL_CARD), [giấy phép dữ liệu LibriTTS-R](https://www.openslr.org/141/)

Ảnh minh họa dạng ảnh chụp được tạo bằng ImageGen tích hợp và lưu tại `content/editorial/media/mock-01/bicycle-repair.png`. Lệnh tạo ảnh đầy đủ nằm trong trường `visualPrompt` của `content/editorial/mock-01-visual-replacements.json`. Bảng giờ giao ở `content/editorial/media/mock-01/east-gate-delivery-slots.png` được dựng từ dữ liệu của cụm Part 3. Cả hai ảnh đã được mở kiểm tra và giải mã PNG. [Điều khoản của công cụ tạo ảnh](https://openai.com/policies/terms-of-use/)

## Kiểm tra lại

```sh
npm run content:import
python tools/editorial_part2.py verify --ffmpeg ffmpeg
python tools/editorial_visuals.py verify --ffmpeg ffmpeg
npm run content:publish
```

Dùng FFmpeg trên PATH hoặc truyền đường dẫn tệp thực thi. Lệnh phát hành hiện trả mã lỗi vì chưa có bộ nội dung được phê duyệt. Các bản nháp còn **27.900 câu chuyên đề** và **4.000 vị trí đề thi thử** cần đạt tiêu chí phê duyệt, tính đa dạng và tư liệu. Một bản sửa nháp có thể trở thành ứng viên để biên tập viên hoàn thiện.
