# Đợt biên tập bổ sung

Giáo trình, câu hỏi và tư liệu đang biên tập được lưu cục bộ. Cổng phát hành yêu cầu sổ duyệt gắn với nội dung cụ thể. Tư liệu nghe nhìn và đề thi còn có yêu cầu riêng về quyền sử dụng và kiểm định độc lập.

## Lý thuyết theo Word

Lượt hiệu đính 16/12/2026 bổ sung 254 đoạn và 132 ô bảng, nâng tổng số lên 309 đoạn và 122 bảng có chỉnh sửa. Cả 364 bài đều có ít nhất một chỉnh sửa nội dung. Cây 383 đề mục giữ nguyên 19 mục điều hướng.

| Phần | Bài đã hiệu đính | Đoạn hiệu đính lũy kế | Ô bảng hiệu đính |
| --- | ---: | ---: | ---: |
| I. Định hướng và kế hoạch | 6 | 7 | 0 |
| II. Ngữ pháp | 186 | 189 | 29 |
| III. Từ vựng | 108 | 71 | 69 |
| IV. Chiến thuật 7 Part | 55 | 33 | 34 |
| V. Nguồn và cách sử dụng | 9 | 9 | 0 |

- Phần I phân biệt số câu đúng dùng khi tự ôn với điểm quy đổi ETS. Phần IV có lịch Reading tham khảo cộng đúng 75 phút và giải thích cách giữ phạm vi khi đối chiếu lời nói, đồ họa và văn bản. [Hướng dẫn thí sinh ETS](https://www.ets.org/pdfs/toeic/toeic-listening-reading-test-examinee-handbook.pdf)
- Phần II làm rõ các cặp cấu trúc dễ lẫn như SVA và SVOA, hai hướng của điều kiện hỗn hợp, dạng chủ động và bị động của nguyên mẫu. [Mẫu mệnh đề](https://learnenglish.britishcouncil.org/free-resources/grammar/english-grammar-reference/clause-structure-verb-patterns), [điều kiện hỗn hợp](https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/conditionals-third-mixed), [nguyên mẫu chủ động và bị động](https://dictionary.cambridge.org/us/grammar/british-grammar/infinitive-active-or-passive)
- Phần III và IV sửa cách dùng, nghĩa tiếng Việt, phạm vi của câu diễn đạt lại và một số mục phát âm. Phần V nêu rõ nên tra ETS cho thể thức, từ điển cho cách dùng và phát âm, ấn phẩm thương mại cho phạm vi công khai của từng sách. [Phát âm của Cambridge](https://dictionary.cambridge.org/pronunciation/english/refund), [cách cập nhật mục lục Word](https://support.microsoft.com/en-au/word/update-a-table-of-contents)

Tệp riêng `content/editorial/lesson-revisions.json` lưu mã khối, mã đề mục và nguồn đối chiếu cho từng chỉnh sửa. Với một đoạn, bản sửa giữ `originalText` và `text`. Với bảng, danh sách `cells` giữ hai giá trị này cùng chỉ số `row` và `column` tính từ 0, kể cả hàng tiêu đề. Công cụ kiểm vị trí và giá trị gốc trước khi áp dụng vào bản xem trước. `npm run content:import` tạo chỉ mục riêng `.content-audit/theory-review.json` để tra bài và các khối đã sửa. Lượt hiệu đính chưa thay thế bước duyệt nội dung độc lập trước khi mở khóa.

### Cấu trúc và tương tác bài học

364 bài có hướng dẫn học riêng trong `content/editorial/lesson-guides.json`. Mỗi hướng dẫn có mục tiêu cụ thể, hai ví dụ Anh–Việt, một lỗi hoặc kết luận sai được giải thích, và tham chiếu tới khối Word. Mã quy tắc lấy từ mã khối và bền qua các lượt hiệu đính. Mục tham khảo hướng dẫn đọc đúng loại nguồn. 19 đề mục điều hướng tiếp tục dẫn đến các mục con.

Mục 3 có timeline, nhãn thời gian và đối chiếu hai thì. Mục 4 và 4A mở từng cụm trong sơ đồ cấu trúc. Mục 9A có bảng đối chiếu V-ing, to V và V nguyên mẫu. Mục 32A tra xuyên bảy bảng họ từ. Người học mở từng hàng để đọc các dạng, nghĩa và cụm từ từ bảng Word.

Mục 40B có năm đoạn minh họa riêng với lời thoại, bản dịch và một bảng lịch cho hội thoại ba người. Kịch bản gốc, biên nhận SHA-256 và tệp audio nằm trong `content/editorial/media/theory-40b/`. Lệnh `python tools/lesson_guides.py --ffmpeg ffmpeg` dựng lại audio bằng bộ nhớ đệm Piper. Bản thu chỉ vào thư mục xem trước `.authoring` sau khi công cụ đối chiếu đủ năm mã bài, lời thoại và checksum. [Thẻ mô hình LibriTTS-R](https://huggingface.co/rhasspy/piper-voices/blob/3ec800d/en/en_US/libritts_r/medium/MODEL_CARD)

Hướng dẫn học và audio đều giữ trạng thái nháp. Bản công khai chỉ nhận hướng dẫn có trạng thái đã duyệt, đúng tham chiếu và nằm trong nội dung được ký duyệt bằng hash. Audio đi kèm cần hồ sơ quyền và kiểm định media.

## Câu hỏi và phân luồng

- Có 114 bản sửa cục bộ. Chương 3 có 36 câu thay thế ở sáu nhóm từ 3.1 đến 3.6. Mỗi câu giữ mã và luồng luyện hoặc kiểm tra gốc, có tình huống, phương án nhiễu, lý do từng lựa chọn và dấu hiệu trong câu. [Hiện tại đơn](https://dictionary.cambridge.org/grammar/british-grammar/present-simple), [các dạng hoàn thành](https://learnenglish.britishcouncil.org/free-resources/grammar/english-grammar-reference/present-perfect), [quá khứ đơn và tiếp diễn](https://dictionary.cambridge.org/uk/grammar/british-grammar/past-continuous-or-past-simple)
- Chương 3 có 32 đoạn hiệu đính ở cả 12 mục về thì. Mỗi đoạn mới gắn đúng mã khối, nguyên văn và heading của Word. Bản gốc được giữ riêng. [Quá khứ hoàn thành](https://dictionary.cambridge.org/grammar/british-grammar/past-perfect-i-had-worked), [tương lai tiếp diễn và hoàn thành](https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/future-continuous-future-perfect)
- Bổ sung 23 đoạn ở ba chương về mẫu câu, hòa hợp chủ–vị và từ nối. Có các cặp so sánh SVOC với SVOO, danh từ trung tâm với cụm chen vào, cũng như hạn chót với thời gian kéo dài. `.content-audit/theory-review.json` nối 383 đề mục với các khối Word và đánh dấu mục điều hướng. [Mẫu mệnh đề](https://learnenglish.britishcouncil.org/free-resources/grammar/english-grammar-reference/clause-structure-verb-patterns), [hòa hợp chủ–vị](https://dictionary.cambridge.org/grammar/british-grammar/subject-verb-agreement), [liên từ chỉ thời gian](https://dictionary.cambridge.org/grammar/british-grammar/while)
- Đợt trước bổ sung 16 câu mệnh đề danh từ và câu gián tiếp, nâng nhóm từ 10 lên 26 họ câu ứng viên. [Câu hỏi gián tiếp](https://dictionary.cambridge.org/uk/grammar/british-grammar/indirect-speech-reporting-questions), [mệnh đề với that](https://dictionary.cambridge.org/us/grammar/british-grammar/that-clauses), [câu chẻ](https://dictionary.cambridge.org/uk/grammar/british-grammar/cleft)
- Đề 01 và 02 có đủ 25 câu Part 2 đã biên tập. Các đề còn lại có một câu Q7 thay thế. Các câu có hai giọng đọc, ba lựa chọn, bản dịch, bằng chứng và lý do chấm riêng.
- Đề 01 có đủ 30 câu Part 4 trong mười bài nói mới. Hai câu yêu cầu dùng đồng thời nội dung đã nghe và một bảng. Đáp án bảng được đối chiếu lại với các ràng buộc về loại đơn, thời gian, sức chứa và thiết bị trong lời thoại.
- Đề 01 đã biên tập 30 câu Part 5 và 16 câu Part 6. Part 6 dùng bốn văn bản gốc với bốn câu chèn. Mỗi câu có bản dịch, lý do cho từng lựa chọn và dẫn chứng trong văn bản. [Mệnh đề thời gian](https://assets.cambridge.org/97811076/48975/excerpt/9781107648975_excerpt.pdf#page=2), [dạng động từ sau giới từ](https://assets.cambridge.org/97805211/65273/excerpt/9780521165273_excerpt.pdf#page=10)
- Part 7 của đề 01 có 54 câu mới trong 10 bài đọc đơn, hai bộ đọc đôi và ba bộ đọc ba văn bản. Các câu nhiều văn bản có dẫn chứng theo mã tài liệu, gồm những câu cần kết hợp hai hay ba nguồn mới chọn được đáp án.
- Đề 01 có đủ sáu câu ảnh Part 1 và 39 câu Part 3, chia thành 13 hội thoại có hai hoặc ba người nói. Ba cụm Part 3 dùng bảng để buộc người làm kết hợp thông tin nghe với giờ, điều kiện dịch vụ hoặc số chỗ còn lại.
- Đề 02 có đủ 30 câu Part 5 và 16 câu Part 6. Bốn đoạn Part 6 có đủ câu chèn và dẫn chứng trong đoạn.
- Đề 02 có đủ 54 câu Part 7 trong 10 bài đọc đơn, hai bộ đọc đôi và ba bộ đọc ba văn bản. 16 câu yêu cầu kết hợp dẫn chứng từ nhiều tài liệu. Các câu có bản dịch, lý do từng lựa chọn và dẫn chứng theo mã tài liệu. [Cấu trúc Part 7 của ETS](https://www.ets.org/pdfs/toeic/toeic-listening-reading-test-examinee-handbook.pdf#page=7)
- Đề 02 có 30 câu Part 4 với mười bài nói, gồm hai bài cần đối chiếu nội dung nghe với bảng. Gói bàn giao bổ sung đủ 6 câu Part 1 và 39 câu Part 3, nâng tổng số lên 200. Hai lời giải Part 3 được làm rõ khi nhập. 155 vị trí tái dùng giữ nguyên lựa chọn, khóa và lý do.
- Đề 01 đã biên tập đủ 200 vị trí. Tổng cộng có 418 vị trí thay thế trong các đề. Kiểm tra dấu vết trùng lặp hiện tại xác nhận các câu thay thế tách khỏi ngân hàng chuyên đề và đề khác. `.content-audit/editorial-worklist.json` liệt kê cụm cần duyệt trong 93 nhóm và các câu còn chung cụm của từng đề.

## Tư liệu

107 bản thu nháp được tạo từ kịch bản mới bằng Piper và giọng LibriTTS-R. Đề 01 có 54 bản thu cho toàn bộ nhóm câu Listening. Đề 02 có 25 bản thu Part 2 và mười bản thu Part 4. Hai bảng Part 4 của Đề 02 được dựng từ chính dữ liệu câu hỏi. Công cụ kiểm checksum, thứ tự cue, thời lượng giải mã, mức tín hiệu và khoảng trả lời. Các manifest dưới `content/editorial/media/` ghi phiên bản mô hình và nguồn. Lượt nghe duyệt của biên tập viên và xác nhận quyền sử dụng vẫn cần hoàn tất. [Thẻ mô hình](https://huggingface.co/rhasspy/piper-voices/blob/3ec800d/en/en_US/libritts_r/medium/MODEL_CARD), [giấy phép dữ liệu LibriTTS-R](https://www.openslr.org/141/)

Gói Đề 02 bổ sung 19 bản thu Flite, sáu ảnh, hai bảng, âm mẫu và bản nghe ghép dài 43:09.840 với đủ 100 mốc trả lời. Bản ghép dùng cả Flite và Piper, còn chờ nghe duyệt và xác nhận quyền. `tools/import_mock02_delivery.py` kiểm hash của tệp bàn giao, đối chiếu câu và khóa với bản nguồn, giải mã media và ghi biên nhận đường dẫn tại `content/editorial/incoming/batch-01-mock-02/`. Câu và hình chuyển về đường dẫn biên tập hiện có, bản nghe nhận từ gói được lưu ở `content/editorial/media/mock-02/received/`.

Nhận dạng ngoại tuyến đối chiếu lời thoại, số câu và nhãn lựa chọn với kịch bản. Bản nghe liên tục của đề 01 nằm ở `.content-audit/mock-01/` và đo được khoảng 45 phút sau khi hiệu chỉnh. Bản ghép có 100 khoảng trả lời theo thứ tự câu, 23 khoảng xem trước ở Part 3 và Part 4, lời hướng dẫn riêng và lời báo chuyển sang Reading. Các khoảng trả lời dài 5, 8 hoặc 12 giây theo dạng câu. Khoảng xem trước 11 hoặc 14 giây là thiết kế riêng của bản mô phỏng. Báo cáo đối chiếu của tệp ghép nằm ở `.content-audit/audio-transcript-review-mock-01-assembled.json`. [Định dạng chính thức](https://www.ets.org/toeic/about/listening-reading.html), [kịch bản đề mẫu và thời gian trả lời](https://www.fr.ets.org/content/dam/ets-org/fr/pdfs/toeic/sample-test-listening-reading.pdf#page=26)

Đề 02 đã chạy đối chiếu ngoại tuyến cho 35 bản thu ở Part 2 và Part 4. Báo cáo `.content-audit/audio-transcript-review-mock-02.json` lưu 196 mốc, 102 so sánh khớp từng từ và 96 cờ để nghe rà lại. Các cờ là kết quả sàng lọc tự động.

Trong gói đã duyệt, đưa dẫn chứng Part 7 vào `documentEvidence` theo mã văn bản. Với đồ họa dạng bảng, đưa tiêu đề, cột và hàng từ nguồn vào `visualTable` để ứng dụng hiển thị nội dung dưới dạng bảng HTML. Ghi nhãn ảnh Part 1 riêng để tránh gợi ý đáp án trong phòng thi.

Ảnh Part 1 được tạo bằng ImageGen tích hợp và lưu trong `content/editorial/media/mock-01/`. Bộ lệnh tạo năm ảnh mới và ghi chú chi tiết nhìn thấy nằm trong `content/editorial/mock-01-part-1-replacements.json`. Ba bảng Part 3 và hai bảng Part 4 được dựng từ dữ liệu của từng cụm. Sáu ảnh và năm bảng đã được kiểm tra trực quan và giải mã PNG. [Điều khoản của công cụ tạo ảnh](https://openai.com/policies/terms-of-use/)

## Kiểm tra lại

```sh
npm run content:import
python tools/editorial_part2.py verify --ffmpeg ffmpeg
python tools/editorial_visuals.py verify --ffmpeg ffmpeg
python tools/editorial_talks.py verify --part 1 --ffmpeg ffmpeg
python tools/editorial_talks.py verify --part 3 --ffmpeg ffmpeg
python tools/editorial_talks.py verify --part 4 --ffmpeg ffmpeg
python tools/editorial_talks.py verify --form mock-02 --part 4 --ffmpeg ffmpeg
python tools/assemble_editorial_listening.py --ffmpeg ffmpeg
python tools/editorial_transcript_check.py --assembled --ffmpeg ffmpeg
npm run content:publish
```

Dùng FFmpeg trên PATH hoặc truyền đường dẫn tệp thực thi. Lệnh phát hành hiện trả mã lỗi vì bộ nội dung cần phê duyệt.

Để dựng lại bảng và bản thu, cài Pillow vào `.editorial-cache/graphics-python` và dùng bộ nhớ đệm mô hình Piper của Part 2. Chạy `python tools/editorial_talks.py render --part 3 --ffmpeg ffmpeg` cho hội thoại hoặc chọn `--part 1` và `--part 4` cho các phần tương ứng.

Để chạy lại đối chiếu audio, cài `faster-whisper==1.2.1`, tải phiên bản mô hình đã ghim vào `.editorial-cache/asr/tiny.en`, rồi chạy `python tools/editorial_transcript_check.py --form all --ffmpeg ffmpeg`. Khi lưu kết quả, công cụ ghi mã SHA-256 của mô hình và từng bản thu đã đối chiếu.
