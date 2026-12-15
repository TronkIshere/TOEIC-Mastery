# Đợt biên tập bổ sung

Tất cả câu và tư liệu trong đợt này ở khu vực biên tập. Cổng phát hành vẫn yêu cầu duyệt nội dung, bằng chứng quyền và kiểm định độc lập trước khi mở đề.

## Câu hỏi và phân luồng

- Có 42 bản sửa cục bộ, gồm 16 bản mới về **Hòa hợp chủ ngữ và động từ** và **Giới từ**. Các bản sửa giữ mã câu gốc, có lời giải cho từng lựa chọn và ghi tham chiếu.
- Đề 01 có đủ 25 câu Part 2 đã biên tập. Mỗi đề còn lại có một câu Q7 thay thế. Các câu có hai người nói, ba lựa chọn, bản dịch, bằng chứng và lý do chấm riêng.
- Đề 01 có đủ 30 câu Part 4 trong mười bài nói mới. Hai câu yêu cầu dùng đồng thời nội dung đã nghe và một bảng. Đáp án bảng được đối chiếu lại với các ràng buộc về loại đơn, thời gian, sức chứa và thiết bị trong lời thoại.
- Đề 01 đã biên tập 30 câu Part 5 và 16 câu Part 6. Part 6 dùng bốn văn bản gốc với bốn câu chèn. Mỗi câu có bản dịch, lý do cho từng lựa chọn và dẫn chứng trong văn bản. [Mệnh đề thời gian](https://assets.cambridge.org/97811076/48975/excerpt/9781107648975_excerpt.pdf#page=2), [dạng động từ sau giới từ](https://assets.cambridge.org/97805211/65273/excerpt/9780521165273_excerpt.pdf#page=10)
- Part 7 của đề 01 có 54 câu mới trong 10 bài đọc đơn, hai bộ đọc đôi và ba bộ đọc ba văn bản. Các câu nhiều văn bản có dẫn chứng theo mã tài liệu, gồm những câu cần kết hợp hai hay ba nguồn mới chọn được đáp án.
- Đề 01 có thêm một câu ảnh Part 1 và cụm ba câu Part 3. Câu nhìn bảng ở Part 3 yêu cầu giao đồng thời hai kiện, loại giờ trước khi xe quay về và chọn lượt sớm nhất còn đủ hai xe đẩy.
- Sau khi thay 178 vị trí trong đồ thị mô phỏng, các vị trí mới đều tách khỏi những nhóm có dấu vết trùng với đề khác hoặc ngân hàng chuyên đề theo kiểm tra hiện tại. Các vị trí nháp còn lại vẫn cần xem xét. `.content-audit/editorial-worklist.json` liệt kê cụm cần duyệt trong 93 nhóm và các câu còn chung cụm của từng đề.

## Tư liệu

56 tệp âm thanh được tạo từ kịch bản mới bằng Piper và giọng LibriTTS-R, gồm 44 tệp Part 2, hai tệp của cụm ảnh và đồ họa đề 01, và mười tệp Part 4. Công cụ kiểm checksum, kích thước, thứ tự cue, thời lượng giải mã, mức tín hiệu ở từng câu nói và khoảng lặng trả lời. Các manifest dưới `content/editorial/media/` trong bộ dữ liệu cục bộ ghi phiên bản mô hình, nguồn và checksum. Lượt nghe duyệt của biên tập viên và xác nhận quyền phát hành đang chờ. [Thẻ mô hình](https://huggingface.co/rhasspy/piper-voices/blob/3ec800d/en/en_US/libritts_r/medium/MODEL_CARD), [giấy phép dữ liệu LibriTTS-R](https://www.openslr.org/141/)

Nhận dạng ngoại tuyến đối chiếu lời thoại, số câu và nhãn lựa chọn với kịch bản. Các đoạn có khác biệt được đưa vào danh sách nghe lại trong `.content-audit/audio-transcript-review.json` của bộ nguồn cục bộ. [Phiên bản mô hình nhận dạng](https://huggingface.co/Systran/faster-whisper-tiny.en/tree/0d3d19a32d3338f10357c0889762bd8d64bbdeba)

Ảnh minh họa dạng ảnh chụp được tạo bằng ImageGen tích hợp và lưu tại `content/editorial/media/mock-01/bicycle-repair.png`. Lệnh tạo ảnh đầy đủ nằm trong trường `visualPrompt` của `content/editorial/mock-01-visual-replacements.json`. Bảng Part 3 và hai bảng Part 4 của đề 01 được dựng từ dữ liệu của từng cụm. Cả bốn hình đã được mở kiểm tra và giải mã PNG. [Điều khoản của công cụ tạo ảnh](https://openai.com/policies/terms-of-use/)

## Kiểm tra lại

```sh
npm run content:import
python tools/editorial_part2.py verify --ffmpeg ffmpeg
python tools/editorial_visuals.py verify --ffmpeg ffmpeg
python tools/editorial_talks.py verify --ffmpeg ffmpeg
npm run content:publish
```

Dùng FFmpeg trên PATH hoặc truyền đường dẫn tệp thực thi. Lệnh phát hành hiện trả mã lỗi vì bộ nội dung cần phê duyệt.

Để dựng lại các bảng và bản thu Part 4, cài Pillow vào `.editorial-cache/graphics-python`, dùng bộ nhớ đệm mô hình Piper của Part 2, rồi chạy `python tools/editorial_talks.py render --ffmpeg ffmpeg`.

Để chạy lại đối chiếu audio, cài `faster-whisper==1.2.1`, tải phiên bản mô hình đã ghim vào `.editorial-cache/asr/tiny.en`, rồi chạy `python tools/editorial_transcript_check.py --form all --ffmpeg ffmpeg`. Khi lưu kết quả, công cụ ghi mã SHA-256 của mô hình và từng bản thu đã đối chiếu.
