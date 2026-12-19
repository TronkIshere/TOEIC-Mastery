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
- Đề 01–04 có đủ 25 câu Part 2 đã biên tập. Đề 05–20 có một câu Q007 thay thế. Các câu có hai giọng đọc, ba lựa chọn, bản dịch, bằng chứng và lý do chấm riêng.
- Đề 01 có đủ 30 câu Part 4 trong mười bài nói mới. Hai câu yêu cầu dùng đồng thời nội dung đã nghe và một bảng. Đáp án bảng được đối chiếu lại với các ràng buộc về loại đơn, thời gian, sức chứa và thiết bị trong lời thoại.
- Đề 01 đã biên tập 30 câu Part 5 và 16 câu Part 6. Part 6 dùng bốn văn bản gốc với bốn câu chèn. Mỗi câu có bản dịch, lý do cho từng lựa chọn và dẫn chứng trong văn bản. [Mệnh đề thời gian](https://assets.cambridge.org/97811076/48975/excerpt/9781107648975_excerpt.pdf#page=2), [dạng động từ sau giới từ](https://assets.cambridge.org/97805211/65273/excerpt/9780521165273_excerpt.pdf#page=10)
- Part 7 của đề 01 có 54 câu mới trong 10 bài đọc đơn, hai bộ đọc đôi và ba bộ đọc ba văn bản. Các câu nhiều văn bản có dẫn chứng theo mã tài liệu, gồm những câu cần kết hợp hai hay ba nguồn mới chọn được đáp án.
- Đề 01 có đủ sáu câu ảnh Part 1 và 39 câu Part 3, chia thành 13 hội thoại có hai hoặc ba người nói. Ba cụm Part 3 dùng bảng để buộc người làm kết hợp thông tin nghe với giờ, điều kiện dịch vụ hoặc số chỗ còn lại.
- Đề 02 có đủ 30 câu Part 5 và 16 câu Part 6. Bốn đoạn Part 6 có đủ câu chèn và dẫn chứng trong đoạn.
- Đề 02 có đủ 54 câu Part 7 trong 10 bài đọc đơn, hai bộ đọc đôi và ba bộ đọc ba văn bản. 16 câu yêu cầu kết hợp dẫn chứng từ nhiều tài liệu. Các câu có bản dịch, lý do từng lựa chọn và dẫn chứng theo mã tài liệu. [Cấu trúc Part 7 của ETS](https://www.ets.org/pdfs/toeic/toeic-listening-reading-test-examinee-handbook.pdf#page=7)
- Đề 02 có 30 câu Part 4 với mười bài nói, gồm hai bài cần đối chiếu nội dung nghe với bảng. Gói bàn giao bổ sung đủ 6 câu Part 1 và 39 câu Part 3, nâng tổng số lên 200. Hai lời giải Part 3 được làm rõ khi nhập. 155 vị trí tái dùng giữ nguyên lựa chọn, khóa và lý do.
- Đề 01 và 02 đã biên tập đủ 200 vị trí mỗi đề. Kiểm tra dấu vết trùng lặp xác nhận các câu thay thế tách khỏi ngân hàng chuyên đề và đề khác theo đồ thị bản nháp. `.content-audit/editorial-worklist.json` liệt kê cụm cần duyệt trong 93 nhóm và các câu còn chung cụm của từng đề.

## Tư liệu

Đợt biên tập Đề 01–02 tạo 107 bản thu nháp bằng Piper và giọng LibriTTS-R. Đề 01 có 54 bản thu cho toàn bộ nhóm câu Listening. Đề 02 có 25 bản thu Part 2 và mười bản thu Part 4 từ đợt này. Hai bảng Part 4 của Đề 02 được dựng từ chính dữ liệu câu hỏi. Công cụ kiểm checksum, thứ tự cue, thời lượng giải mã, mức tín hiệu và khoảng trả lời. Các manifest dưới `content/editorial/media/` ghi phiên bản mô hình và nguồn. Lượt nghe duyệt của biên tập viên và xác nhận quyền sử dụng vẫn cần hoàn tất. [Thẻ mô hình](https://huggingface.co/rhasspy/piper-voices/blob/3ec800d/en/en_US/libritts_r/medium/MODEL_CARD), [giấy phép dữ liệu LibriTTS-R](https://www.openslr.org/141/)

Gói Đề 02 bổ sung 19 bản thu Flite, sáu ảnh, hai bảng, âm mẫu và bản nghe ghép dài 43:09.840 với đủ 100 mốc trả lời. Bản ghép dùng cả Flite và Piper, còn chờ nghe duyệt và xác nhận quyền. `tools/import_mock02_delivery.py` kiểm hash của tệp bàn giao, đối chiếu câu và khóa với bản nguồn, giải mã media và ghi biên nhận đường dẫn tại `content/editorial/incoming/batch-01-mock-02/`. Câu và hình chuyển về đường dẫn biên tập hiện có, bản nghe nhận từ gói được lưu ở `content/editorial/media/mock-02/received/`.

Nhận dạng ngoại tuyến đối chiếu lời thoại, số câu và nhãn lựa chọn với kịch bản. Bản nghe liên tục của đề 01 nằm ở `.content-audit/mock-01/` và đo được khoảng 45 phút sau khi hiệu chỉnh. Bản ghép có 100 khoảng trả lời theo thứ tự câu, 23 khoảng xem trước ở Part 3 và Part 4, lời hướng dẫn riêng và lời báo chuyển sang Reading. Các khoảng trả lời dài 5, 8 hoặc 12 giây theo dạng câu. Khoảng xem trước 11 hoặc 14 giây là thiết kế riêng của bản mô phỏng. Báo cáo đối chiếu của tệp ghép nằm ở `.content-audit/audio-transcript-review-mock-01-assembled.json`. [Định dạng chính thức](https://www.ets.org/toeic/about/listening-reading.html), [kịch bản đề mẫu và thời gian trả lời](https://www.fr.ets.org/content/dam/ets-org/fr/pdfs/toeic/sample-test-listening-reading.pdf#page=26)

Đề 02 đã chạy đối chiếu ngoại tuyến cho 35 bản thu ở Part 2 và Part 4. Báo cáo `.content-audit/audio-transcript-review-mock-02.json` lưu 196 mốc, 102 so sánh khớp từng từ và 96 cờ để nghe rà lại. Các cờ là kết quả sàng lọc tự động.

Trong gói đã duyệt, đưa dẫn chứng Part 7 vào `documentEvidence` theo mã văn bản. Với đồ họa dạng bảng, đưa tiêu đề, cột và hàng từ nguồn vào `visualTable` để ứng dụng hiển thị nội dung dưới dạng bảng HTML. Ghi nhãn ảnh Part 1 riêng để tránh gợi ý đáp án trong phòng thi.

Ảnh Part 1 được tạo bằng ImageGen tích hợp và lưu trong `content/editorial/media/mock-01/`. Bộ lệnh tạo năm ảnh mới và ghi chú chi tiết nhìn thấy nằm trong `content/editorial/mock-01-part-1-replacements.json`. Ba bảng Part 3 và hai bảng Part 4 được dựng từ dữ liệu của từng cụm. Sáu ảnh và năm bảng đã được kiểm tra trực quan và giải mã PNG. [Điều khoản của công cụ tạo ảnh](https://openai.com/policies/terms-of-use/)

## Bộ mẫu nghiệm thu nội bộ Đề 01 và 02

Ngày 17/12/2026, chọn Đề 01 và Đề 02 làm bộ mẫu bàn giao nội bộ cho Đề 03–20, dựa trên hồ sơ biên tập hiện có. Mỗi đề có 200 câu gồm 100 câu Listening và 100 câu Reading, 54 nhóm nghe và 100 mốc trả lời. Dùng hai đề này để đối chiếu cách đặt ID, nối câu hỏi với tư liệu, ghi dẫn chứng trong lời giải và đóng gói bản nghe.

| Đề | Bản nghe ghép và cue | Ảnh và đồ họa | Dữ liệu biên tập |
| --- | --- | --- | --- |
| 01 | 44:44.434. `.content-audit/mock-01/listening-review.mp3` và `listening-review.json` trong cùng thư mục. | 6 ảnh Part 1 và 5 bảng Part 3–4 trong `content/editorial/media/mock-01/`. | Các tệp `mock-01-part-*-replacements.json`, `mock-01-part-2-completion.json`, `mock-part-2-replacements.json` và `mock-01-visual-replacements.json` trong `content/editorial/`. |
| 02 | 43:09.840. `listening.mp3`, `cues.json`, `transcript.jsonl` và `sample.mp3` trong `content/editorial/media/mock-02/received/`. | 6 ảnh Part 1 và 4 bảng Part 3–4 trong `content/editorial/media/mock-02/`. | Dùng `import-paths.json` trong `content/editorial/incoming/batch-01-mock-02/` để tra `form.json`, `answers.json` và các tư liệu. Hai lời giải sửa khi nhập được ghi trong `local-rationale-edits.json` ở cùng thư mục. |

**Trạng thái phát hành của cả hai đề: bản nháp, chờ duyệt.** Khi chuẩn bị phát hành, đối chiếu bản nghe với cue và transcript, rà câu hỏi, đáp án và dẫn chứng theo phiên bản đã chọn, rồi ghi người duyệt và bằng chứng quyền phân phối vào hồ sơ phát hành.

## Gói nội bộ Đề 03 và 04

Ngày 17/12/2026, chốt bản bàn giao nội bộ v1 tại `content/editorial/incoming/batch-02-mocks-03-04/TOEIC-Mastery-03-04-noi-bo-v1.zip`. Biên nhận `internal-handoff.json` cùng thư mục ghi SHA-256 của gói, kết quả kiểm 150 mục trong ZIP, mã câu và đáp án của cả hai đề, cùng thứ tự 100 mốc trả lời mỗi đề. Đây là bản dùng để tham chiếu khi bàn giao Đề 03 và 04.

`npm run dev` xác minh biên nhận và dựng hai đề vào `.authoring/`. Trang [Thư viện đề thi thử nội bộ](http://localhost:5173/#/mocks) mở phòng thi 200 câu, sử dụng bản nghe ghép và đồng hồ Reading 75 phút. Ứng dụng chỉ tải khóa đáp án khi nộp bài và lưu kết quả vào lịch sử bản nháp.

Bản GitHub Pages lấy các đề luyện 03 và 04 từ `public/study/mocks/`. Mỗi đề dùng phòng thi 200 câu, bản nghe ghép và đồng hồ Reading 75 phút. Danh mục công khai đánh dấu `studyPlayable` cho hai đề, còn cổng phát hành kho kiểm định tiếp tục dùng `ready`. Gói web có ghi nguồn ảnh ImageGen, audio Piper và giấy phép CC BY 4.0 của mô hình giọng LibriTTS-R.

Dữ liệu biên tập nằm trong `content/editorial/mock-03-part-*.json` và `content/editorial/mock-04-part-*.json`, bên cạnh Q007 tái dùng từ kho Part 2. Đề 03 nhập đủ nội dung từ tài liệu bàn giao. Đề 04 bổ sung 46 câu Part 7, gồm câu Q149 mới và nội dung từ Q156 đến Q200. Sáu câu Q149–154 trong tài liệu dịch sang Q150–155 để giữ đúng cụm văn bản nguồn. Mỗi đề đủ 100 câu Listening và 100 câu Reading.

| Đề | Nhóm nghe | Mốc trả lời | Bản nghe ghép | Ảnh Part 1 | Bảng Part 3–4 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 03 | 54 | 100 | 45:01.997 | 6 | 4 |
| 04 | 54 | 100 | 44:12.359 | 6 | 4 |

Gói v1 có đề thi, phiếu trả lời, đáp án và lời giải tiếng Việt, bản nghe ghép, clip từng nhóm, cue, ảnh, bảng và manifest checksum. `photo-manifest.json` của từng đề lưu prompt ảnh và mã câu. Các ảnh do ImageGen tạo, đã đối chiếu trực quan với đáp án. Bản nghe tổng hợp bằng Piper. Đồ thị bản nháp ghi nhận 0 câu thuộc cụm trùng với kho luyện hoặc đề khác ở mỗi đề. Trạng thái phát hành là bản nháp đang chờ nghe duyệt, rà ngôn ngữ độc lập, hiệu chuẩn độ khó và phê duyệt quyền công bố.

Đã giải mã và kiểm thứ tự các mốc trả lời của hai bản nghe ghép. Nhận dạng tiếng nói ngoại tuyến trên clip từng nhóm đánh dấu 105 đoạn của Đề 03 và 104 đoạn của Đề 04 để nghe rà. Các báo cáo QA trong gói ghi lời dự kiến, kết quả nhận dạng và checksum từng clip.

## Gói luyện Đề 05–20

Tám tài liệu Word bàn giao cung cấp 3.200 câu, khóa đáp án, giải thích tiếng Việt, văn bản Reading, kịch bản Listening và dữ liệu bảng. Đợt nhập giữ mã câu và mã nhóm của dự án. Mỗi đề có 100 câu Listening, 100 câu Reading, sáu ảnh Part 1 theo mô tả nguồn và bốn bảng Part 3–4. Audio dùng giọng Piper LibriTTS-R với 54 nhóm nghe và 100 mốc trả lời. Reading có đồng hồ 75 phút.

Gói cục bộ nằm ở `content/editorial/incoming/batch-03-mocks-05-20/`. Bản web luyện tập đọc đề từ `public/study/mocks/` và chỉ tải khóa khi nộp bài. Danh mục gắn `studyPlayable` để mở phòng thi luyện tập. Các mục `ready` thuộc quy trình duyệt phát hành.

Đề 01 và 02 dùng lại tư liệu từ hai bộ mẫu nội bộ để mở phòng thi trong cùng thư viện đề luyện.

## Bộ mẫu Hiện tại đơn

Chuyên đề `tense-present-simple` dùng lại mã câu và phân luồng của 300 vị trí thuộc mục 3.1 trong kho Word. Giữ sáu câu đã biên tập và thay 294 câu còn lại bằng câu có ngữ cảnh, phương án nhiễu và lời giải riêng. Bộ luyện có 200 câu. Bộ kiểm tra có 100 câu với tình huống hội thoại, quy trình, lịch và hiệu đính câu. Mỗi câu có bốn lựa chọn, đáp án và dẫn chứng bám vào đề bài.

Nguồn biên tập của hai bộ nằm trong `content/editorial/study-extras.json`. Bộ web xuất sang `public/study/questions/tense-present-simple.json` và giữ lời giải trong tệp đáp án riêng. Giao diện Luyện tập và Kiểm tra đều cho chọn toàn bộ số câu đang khả dụng của chuyên đề. Kết quả được chấm theo số câu đúng.

## Mở rộng kho 93 chuyên đề

Bản tự học có bài làm được ở 91 trong 93 chuyên đề nguồn. 89 chuyên đề có cả luyện và tự kiểm tra. Đợt này biên tập 174 câu cho 47 chuyên đề ngữ pháp, cấu trúc, đọc, nhận diện từ và cụm từ cố định, đồng thời tạo câu hỏi nghĩa từ từ 34 bộ Word. Mỗi họ mục từ trong bộ Word chỉ vào một luồng. Mỗi phương án của bộ này được đối chiếu với mục từ và nghĩa nguồn.

Ba bộ đạt đủ 200 câu luyện và 100 câu tự kiểm tra là Hiện tại đơn, Từ vựng bổ sung theo ngữ cảnh TOEIC và Cụm từ cố định. Số câu khả dụng của từng bộ hiển thị trong giao diện. Part 2 và 3 đang có bài luyện. Part 1 và 4 có trong đề thi thử, phần luyện và kiểm tra theo chuyên đề đang chờ tư liệu riêng.

## Hoàn thiện thêm bảy chuyên đề Word

Đủ 200 câu luyện và 100 câu kiểm tra cho Từ đa nghĩa, Họ từ và vị trí từ loại, Động từ bất quy tắc, Từ vựng chuyên sâu theo quy trình công việc, Paraphrase, Danh từ và Tính từ. Tổng cộng mười chuyên đề đạt chỉ tiêu trên bản tự học.

Từ đa nghĩa dùng các nghĩa và cụm phân biệt trong mục 32E. Họ từ dùng các ô có từ loại xác định trong bảng 32A. Động từ bất quy tắc giữ bảng 14D và bổ sung các dạng thông dụng. Bộ quy trình công việc nhận thêm 192 mục Word phù hợp từ mục 32B còn dư sau khi phân vào kho câu hỏi. Paraphrase dùng các cặp diễn đạt trong mục 32C, câu đối chiếu trong mục 32G và câu mới về điều kiện, định lượng, thời hạn và mức độ chắc chắn.

Danh từ dùng các cụm có gắn từ loại trong kho Word. Tính từ dùng các cụm tương ứng trong Word và câu biên tập bổ sung cho những dạng có trong bảng 32A. Câu điền khuyết giữ ngữ cảnh, nghĩa đích và lời giải cho từng lựa chọn.

Các dạng của cùng từ gốc, nghĩa khác nhau của cùng từ và các cặp diễn đạt dùng chung ngữ liệu được khóa về một luồng. 20 đề thi thử dùng các gói đã có. Mốc 200/100 của từng chuyên đề được kiểm riêng qua cấu hình và thao tác trên giao diện.

## Hoàn thiện bốn chuyên đề từ vựng gần đủ nhất

Giữ 455 câu Word đã có và thêm 745 câu cho bốn chuyên đề. Mỗi bộ có 200 câu luyện và 100 câu kiểm tra.

| Chuyên đề | Câu luyện bổ sung | Câu kiểm tra bổ sung |
| --- | ---: | ---: |
| 32C. Collocation và paraphrase | 92 | 47 |
| 32N. Giải trí, văn hóa, xuất bản, cộng đồng và sức khỏe | 128 | 64 |
| 32I. Thành ngữ và diễn đạt giao tiếp công sở | 131 | 66 |
| 32K. Ngôn ngữ văn bản công sở và thuật ngữ viết tắt | 144 | 73 |

Các câu bổ sung mở rộng nhóm nghĩa và tình huống đã có trong giáo trình. 32C dùng các cụm diễn đạt tương đương theo tình huống 32G. 32N phân biệt thuật ngữ thuộc sáu tiểu mục. 32I đặt thành ngữ và cụm động từ vào hội thoại, thông báo và trao đổi công việc. 32K phân biệt thuật ngữ trong thư, biểu mẫu, báo cáo, hợp đồng và các chữ viết tắt theo nghiệp vụ. Mỗi mục bổ sung có một câu đích và một phần sử dụng. Các phương án nhiễu của câu bổ sung được lấy trong cùng phần và có giải thích.

## Hoàn thiện chuyên đề 32F

Giữ 81 câu Word và bổ sung 219 câu điền khuyết về từ gần nghĩa và collocation dễ nhầm. Mỗi nhóm so sánh trong mục 32F có thêm hai ngữ cảnh với cùng phần sử dụng như câu gốc. Thêm 57 ngữ cảnh về mua hàng, lịch hẹn, văn bản, dịch vụ và báo cáo để hoàn chỉnh 200 câu luyện và 100 câu kiểm tra. Mỗi lời giải nêu cấu trúc hoặc sắc thái nghĩa quyết định đáp án.

## Hoàn thiện chuyên đề 32J

Giữ 72 câu Word và bổ sung 228 câu suy luận nghĩa, chọn dạng từ và xác định cấu tạo cụm. Câu mới khai thác 73 nhóm tiền tố, gốc từ, hậu tố và quy tắc trong mục 32J. Giữ các câu dùng cùng nhóm gốc hoặc quy tắc trong một phần. Kết quả đạt 200 câu luyện và 100 câu kiểm tra.

## Hoàn thiện chuyên đề 40G

Giữ 72 câu Word, thêm 73 câu phân tích ví dụ trong giáo trình và 155 câu chọn đoạn trao đổi dựa trên tình huống hoặc hàm ý. Toàn bộ câu bám vào chức năng của từ chuyển ý hoặc mẫu giao tiếp. Các ví dụ của cùng mẫu dùng chung phần với câu Word tương ứng. Kết quả đạt 200 câu luyện và 100 câu kiểm tra.

## Hoàn thiện 40H, 31 và 32H

| Chuyên đề | Câu luyện bổ sung | Câu kiểm tra bổ sung |
| --- | ---: | ---: |
| 40H. Sắc thái nghĩa, logic và phạm vi bằng chứng | 162 | 82 |
| 31. Cụm động từ và collocation trọng điểm | 167 | 84 |
| 32H. Họ từ phân hóa và bẫy chuyển loại | 170 | 85 |

40H giữ 56 câu Word và thêm 244 đoạn trích độc lập với ba cách phân loại nhận định. Các mục bao gồm độ chắc chắn, phạm vi, điều kiện, thời hạn và chiều nguyên nhân. Chuyên đề 31 giữ 49 câu Word và thêm 120 ngữ cảnh cụm động từ, cùng 131 câu điền cụm có ngữ liệu từ các mục 32L, 32C và 32B. 32H giữ 45 câu Word và thêm 255 ngữ cảnh phân biệt dạng từ theo 45 nhóm trong bảng 32H. Các câu cùng nhóm so sánh ở 40H và 32H đi theo phần sử dụng của câu Word tương ứng. Cả ba chuyên đề đạt 200 câu luyện và 100 câu kiểm tra.

## Hoàn thiện chuyên đề 15

Giữ 40 câu Word và thêm 260 câu phân biệt thuật ngữ tuyển dụng và nhân sự. Nội dung mở rộng từ các mục 15, 32B và 32L, bao quát mười nhóm từ tìm ứng viên, đánh giá, điều kiện nhận việc và đào tạo đến bố trí ca, lương, quyền lợi, phát triển và bàn giao. Mỗi thuật ngữ bổ sung có một câu đích. 31 thuật ngữ khớp mục đang làm được trong kho Word và được xếp theo phần sử dụng của mục tương ứng. Kết quả đạt 200 câu luyện và 100 câu kiểm tra.

## Hoàn thiện chuyên đề 16

Giữ 40 câu Word và thêm 260 câu Quản trị và văn phòng. Bộ mới gồm 140 câu điền từ và cụm từ trong ngữ liệu Word và 120 câu phân biệt thuật ngữ. Nội dung bao quát họp, phê duyệt, truyền thông, hồ sơ, lịch và lễ tân, quản lý cơ sở, luồng xử lý và lập kế hoạch. Những ngữ liệu Word đã có bài tập đi theo phần sử dụng tương ứng. Kết quả đạt 200 câu luyện và 100 câu kiểm tra.

## Hoàn thiện các chuyên đề 17, 18, 19, 20, 30 và 32

Mỗi chuyên đề giữ 40 câu đang làm được và bổ sung 173 câu luyện cùng 87 câu kiểm tra. Sáu chuyên đề có đủ 200 câu luyện và 100 câu kiểm tra.

| Chuyên đề | Trọng tâm bổ sung | Câu bổ sung từ mục Word khác | Câu biên tập theo chủ đề |
| --- | --- | ---: | ---: |
| 17. Hợp đồng và pháp lý | Hình thành, hiệu lực, bàn giao, xử lý vi phạm, chấm dứt và tranh chấp | 60 | 200 |
| 18. Kế toán và tài chính | Bút toán, báo cáo, thu chi, tài sản, ngân sách và kiểm toán | 80 | 180 |
| 19. Mua hàng và cung ứng | Chọn nguồn, hồ sơ mua, nhận hàng, tồn kho, trả hàng và kế hoạch cung ứng | 80 | 180 |
| 20. Vận chuyển và logistics | Tuyến vận tải, chứng từ, kho, bảo vệ hàng, cước và ngoại lệ giao nhận | 80 | 180 |
| 30. Trạng từ, tính từ và động từ nâng cao | Độ chắc chắn, cách thức, mức độ, thay đổi và động từ trong công việc | 100 | 160 |
| 32. Cụm giới từ và diễn đạt công sở | Thời hạn, điều kiện, trao đổi công việc, thẩm quyền, phạm vi và địa điểm | 100 | 160 |

Các mục có cụm khớp với ngữ liệu minh họa được đưa vào bài điền. Các câu còn lại kiểm tra khả năng nhận diện thuật ngữ hoặc cách diễn đạt theo nghĩa và phạm vi sử dụng. Mỗi đích từ vựng bổ sung chỉ xuất hiện một lần trong chuyên đề. Các mục có sẵn trong kho giữ phần sử dụng tương ứng. Câu có cùng đoạn minh họa chỉ dùng đoạn đó ở một phần trong từng bộ.

## Hoàn thiện 21, 23, 40J, 22, 26, 25 và 28

| Chuyên đề | Câu luyện bổ sung | Câu kiểm tra bổ sung |
| --- | ---: | ---: |
| 21. Marketing và bán hàng | 174 | 87 |
| 23. Sản xuất và chất lượng | 174 | 87 |
| 40J. Đọc sâu – logic, phạm vi và liên kết thông tin | 174 | 87 |
| 22. Dịch vụ khách hàng | 174 | 88 |
| 26. Bất động sản và cơ sở vật chất | 174 | 88 |
| 25. Sự kiện, hội nghị và đào tạo | 175 | 88 |
| 28. Sức khỏe, bảo hiểm và an toàn | 175 | 88 |

Sáu bộ từ vựng dùng ngữ liệu từ các mục Word liên quan và câu biên tập theo từng chuyên đề. Bài tập phân biệt nghĩa trong phạm vi sử dụng và điền thuật ngữ vào câu trích khi ngữ liệu có đích phù hợp. Mỗi đích bổ sung xuất hiện một lần trong từng bộ. Câu tham chiếu mục đã có trong kho giữ phần sử dụng tương ứng.

40J giữ 39 câu Word và bổ sung 261 câu từ 87 cặp đoạn đọc. Mỗi cặp có ba nhận định để đối chiếu về điều kiện, mốc thời gian, quy chiếu, nguyên nhân hoặc thông tin giữa hai tài liệu. Ngữ liệu của 58 cặp thuộc phần luyện và 29 cặp thuộc phần kiểm tra. Cả bảy chuyên đề đạt 200 câu luyện và 100 câu kiểm tra.

## Hoàn thiện 24, 27, 32M, 40K và 29

| Chuyên đề | Câu luyện bổ sung | Câu kiểm tra bổ sung |
| --- | ---: | ---: |
| 24. Du lịch và giao thông | 176 | 88 |
| 27. Công nghệ và dữ liệu | 176 | 89 |
| 32M. Phân biệt từ vựng theo vai trò, sắc thái và kết hợp từ | 176 | 89 |
| 40K. Listening chuyên sâu – giải mã câu nói và bẫy thông tin | 177 | 89 |
| 29. Nhà hàng, bán lẻ và đời sống | 178 | 90 |

24 dùng ngữ liệu về đặt chỗ, phương tiện, hành lý và đổi chuyến. 27 bao quát phần mềm, thiết bị, quyền truy cập, dữ liệu và hỗ trợ công nghệ. 29 tập trung vào thực đơn, gọi và nhận món, quầy thanh toán, đổi trả và dịch vụ hằng ngày. Các bộ dùng mục Word liên quan cùng câu biên tập theo từng chuyên đề.

32M giữ 35 câu Word và bổ sung 265 câu điền theo vai trò, ngữ cảnh và cách kết hợp của 40 nhóm từ trong giáo trình. Các ví dụ thuộc cùng nhóm được đưa vào chung một phần.

40K giữ 34 câu Word và bổ sung 266 câu có âm thanh từ 89 đoạn hội thoại dùng giọng tổng hợp tiếng Anh Mỹ. Phần luyện có 59 đoạn và phần kiểm tra có 30 đoạn. Hai đoạn có câu đối chiếu thêm với bảng. Bản ghi lời thoại xuất hiện cùng đáp án sau khi chấm. Các câu cùng đoạn học chung một phần. Cả năm chuyên đề đạt 200 câu luyện và 100 câu kiểm tra.

## Mệnh đề danh từ, lời nói gián tiếp và ba thì hiện tại

Mệnh đề danh từ và câu gián tiếp giữ 16 câu đã xuất bản và bổ sung 284 câu về trật tự từ trong câu hỏi gián tiếp, từ nối, chức năng của mệnh đề và cách tường thuật câu nói, câu hỏi hoặc yêu cầu. Nội dung bám theo 14B và 14F trong giáo trình.

Hiện tại tiếp diễn, Hiện tại hoàn thành và Hiện tại hoàn thành tiếp diễn giữ sáu câu đã xuất bản ở mỗi nhóm và bổ sung 294 câu mỗi nhóm theo mục 3.2–3.4 và 14H.1. Các tình huống luyện cấu trúc câu, ý nghĩa của thời và thể, cách đặt câu hỏi, cùng các dấu hiệu thời gian. Mọi câu trong cùng tình huống nằm chung ở phần luyện hoặc phần kiểm tra. Cả bốn chuyên đề đạt 200 câu luyện và 100 câu kiểm tra.

## Bốn thì quá khứ

Quá khứ đơn và Quá khứ tiếp diễn giữ sáu câu đã xuất bản ở mỗi nhóm và bổ sung 294 câu mỗi nhóm. Nội dung theo mục 3.5–3.6, gồm sự kiện đã hoàn tất, chuỗi hành động, thói quen quá khứ, hành động đang diễn ra tại một mốc, hai hoạt động song song và sự kiện chen vào.

Quá khứ hoàn thành và Quá khứ hoàn thành tiếp diễn giữ bốn câu đã xuất bản ở mỗi nhóm và bổ sung 296 câu mỗi nhóm. Nội dung theo mục 3.7–3.8, tập trung vào thứ tự trước sau, trạng thái chưa hoàn tất tính đến một mốc, thời lượng, hoạt động lặp lại và dấu vết của quá trình trước đó. Các câu thuộc cùng tình huống nằm trọn trong một phần. Mỗi chuyên đề có 200 câu luyện và 100 câu kiểm tra.

## Hoàn tất định mức 93 chuyên đề

Đợt này bổ sung 13.386 câu cho 45 chuyên đề, bắt đầu từ bốn thì tương lai. Ngân hàng chuyên đề có 18.600 câu luyện và 9.300 câu kiểm tra. Bộ minh họa bảy mẫu câu có thêm 7 câu luyện và 3 câu kiểm tra, được thống kê riêng.

Các câu mới dựa trên quy tắc, từ vựng, ví dụ và tình huống trong kho. Một số bài dùng chung mẫu câu với ngữ cảnh thay đổi. Các câu khai thác cùng một đoạn đọc, bản ghi hoặc tình huống trong chuyên đề mới được xếp cùng phần luyện hoặc cùng phần kiểm tra. Part 1 tái sử dụng 120 ảnh từ 20 đề có sẵn. Part 1–4 bổ sung 420 bản ghi tổng hợp bằng Piper và giọng LibriTTS-R. Người học có thể gặp lại ảnh khi làm đề thi thử.

Kiểm tra tự động đối chiếu số lượng theo từng phần, mã câu, câu dẫn, lựa chọn, đáp án, lời giải, dẫn chứng và mã SHA-256. Việc đọc duyệt nội dung và nghe duyệt từng bản ghi vẫn cần thực hiện riêng.

## Thẻ từ vựng và phát âm

Kho có 2.877 thẻ với mã và thứ tự gốc trong 34 chủ đề. Phần bổ sung giữ ví dụ hoặc cụm dùng từ Word và thêm 266 câu cho mục 32D. Các thẻ 32F đặt phần so sánh nghĩa tiếng Việt và ví dụ tiếng Anh vào đúng trường. Nhãn từ loại lấy từ ghi chú có sẵn hoặc quy tắc theo ngữ cảnh. Thẻ về cấu tạo từ và chiến lược đọc, nghe dùng nhãn loại kiến thức. Bảng 32A cung cấp họ từ cho 558 thẻ. Có thêm 354 thẻ liên kết tới các cụm liên quan tìm được trong kho.

Tệp trong `public/study/audio/vocab/` dùng giọng Mỹ LibriTTS-R của Piper, người đọc 20. 2.567 tệp phục vụ 2.877 thẻ vì các thẻ cùng cách đọc dùng chung tệp. IPA dựa trên eSpeak NG với một số điều chỉnh từ đa nghĩa. IPA và bản ghi tổng hợp cần đối chiếu thêm nếu dùng cho đánh giá phát âm. Đổi giọng TTS trên thiết bị giữ nguyên phần IPA Mỹ.

Để dựng lại từ bản tự học hiện có, cần nguồn `content/source/`, kho biên tập và bộ đệm Piper như khi tạo bài nghe. Các thư viện nằm trong `.editorial-cache/python` gồm piper-tts, onnxruntime, numpy và imageio-ffmpeg. Dùng đúng mô hình và cấu hình đã ghi mã kiểm tra trong `tools/editorial_part2.py`.

1. Chạy `python tools/vocabulary_audio.py` để tạo các bản ghi còn thiếu. Thêm `--force` để dựng lại toàn bộ.
2. Chạy `python tools/export_vocabulary.py` để đối chiếu nguồn, bổ sung IPA, ví dụ và ghi lại danh mục checksum. Nếu thay đổi thứ tự nguồn, đối chiếu các ánh xạ theo dòng, nhất là 32D và 32E.
3. Chạy `npm run build` và `npm run audit:dist` cùng giá trị `VITE_BASE_PATH`. Kiểm tra các tệp âm thanh dư hoặc thiếu trước khi triển khai.

## Lời giải cho 93 chuyên đề

Mỗi chuyên đề có 200 câu luyện và 100 câu kiểm tra. Các gói trong `public/study/answers` giữ riêng phần chữa bài. Mỗi đáp án có `sentenceTranslationVi`, `errorCode`, `recognitionTipVi` và `contrastVi`. Mã lỗi dùng để nhóm các câu cần ôn. Các câu cùng quy tắc có thể dùng chung một ví dụ đối chiếu. Với câu hỏi từ vựng, bản dịch có thể là nghĩa của mục từ hoặc cụm cần phân biệt. Phần đọc và nghe dùng các đoạn dẫn chứng hoặc lượt thoại liên quan.

Giữ nguyên bản dịch đã có và ưu tiên dữ liệu trích từ Word. Các cụm công việc trong `tools/study_phrases.json` kết hợp với mẫu dịch trong `tools/study_templates.txt`. Phần tiếng Anh còn lại dùng mô hình Argos Anh–Việt 1.9 chạy trên máy biên tập. Nhãn `explanationSource=assisted` đánh dấu bản dịch tham khảo. Chưa có bước duyệt thủ công từng câu.

Khi bổ sung nội dung, chạy bộ xuất chuyên đề trước. Bộ xuất giữ lời giải khi đề, đáp án và dẫn chứng vẫn khớp. Với câu mới, cài `ctranslate2` và `sentencepiece` vào môi trường Python, đặt thư mục `model` và `sentencepiece.model` của gói Argos trong `.editorial-cache/translate-en_vi-1_9/`. Chạy `python tools/study_translations.py` rồi `python tools/study_explanations.py` từ thư mục dự án. Bước đầu chỉ dịch những đoạn còn thiếu trong bộ nhớ đệm. Bước sau dùng hai bảng `study_rules.txt` và `study_lexical_rules.txt` để tạo hướng dẫn và cập nhật mã băm. Trang web chỉ đọc JSON đã xuất. Quy trình kiểm tra bản build kiểm tra cả bốn trường và tập mã câu của mỗi chuyên đề.

## Bổ sung cấu trúc, luyện nghe và lời giải thi thử

Gói công khai có 28.510 vị trí câu hỏi ngoài đề thi thử. Trong đó có 27.900 câu thuộc 93 chuyên đề, 10 câu minh họa và hai bộ bổ sung, mỗi bộ 200 câu luyện và 100 câu kiểm tra. Tổng cộng với 4.000 câu thi thử là 32.510 vị trí. Một số bài sử dụng chung ngữ liệu.

- `tools/study_lab.py` khai thác nhãn cụm từ trong bảy mẫu câu, giữ phần luyện và kiểm tra theo nguồn. Bài xếp cụm và gán vai trò có đáp án riêng cho từng cụm. Bài sửa trật tự dùng câu kể và các phương án đảo vị trí.
- `tools/study_scenes.py` tạo 300 sơ đồ sáu đồ vật khác nhau và bản ghi bốn lựa chọn bằng Piper. Chạy công cụ này trước khi xuất lại nếu chưa có MP3. Sơ đồ rèn nghe vị trí, không mô phỏng ảnh chụp. 120 ảnh thi thử vẫn được dùng trong bộ ôn theo ảnh đề.
- `tools/mock_explanations.py` dùng câu hỏi, lựa chọn, dẫn chứng và bảng quy tắc để bổ sung mã, mẹo và ví dụ cho cả 20 đề. Các đáp án đúng được giữ nguyên. Bảng quy tắc cho phép nhiều câu cùng dạng dùng chung ví dụ. Chạy lại công cụ sau khi thay đổi dữ liệu đề.
- Đợt rà soát đã sửa 91 bản dịch chuyên đề và điều chỉnh cách ghi IPA trên 13 thẻ. `python tools/check_study_audio.py` dùng PyAV và NumPy để giải mã 3.421 tệp, kiểm tín hiệu và đối chiếu thời lượng 20 bản nghe. Kiểm tra kỹ thuật không xác nhận ngữ nghĩa, độ tự nhiên hay quyền phân phối. Việc rà từng câu, từng âm và hồ sơ ký duyệt vẫn cần người phụ trách.
- Bộ lọc ước lượng độ khó dựa trên độ dài, số tài liệu và thao tác. Chế độ câu mới loại các nhóm đã có trong lịch sử. Sổ lỗi lấy câu luyện cùng chuyên đề, ưu tiên cùng mã lỗi. Lần chấm đầu tiên quyết định lịch ôn sau 1, 3, 7, 14 hoặc 30 ngày. Một lần thử lại trong cùng phiên không tăng bậc ôn.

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
