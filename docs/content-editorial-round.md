# Quy trình biên tập và kiểm tra nội dung

Xem [README](../README.md) để biết các tính năng đang mở và [nhật ký các đợt nhập trước](https://github.com/TronkIshere/TOEIC-Mastery/blob/ecb8da80637a77d926796c1a3ba456b8adfad148/docs/content-editorial-round.md) khi cần truy vết số liệu từng đợt.

## Nguồn và đầu ra

- Bản tự học công khai đọc `public/study/manifest.json`. Trong bản này `topicIds` liệt kê 93 chuyên đề chính, còn `skills` bao gồm cả bộ bổ sung. Dùng `studyPractice`, `studyCheck` và `studyPlayable` để đếm nội dung đang mở.
- Kho biên tập cục bộ gồm Word, `content/source/`, `content/editorial/` và `question-book/`. Chạy `npm run content:import` để dựng bản xem trước. `python tools/export_web_study.py` ghi lại các gói tự học, bộ bổ sung và bảng mã băm. Chỉ chạy bước xuất khi có đủ nguồn và tư liệu.
- Bộ đã duyệt sử dụng `content/release/`, `approved` và `ready`. Hồ sơ đánh giá nội dung và quyền của từng tư liệu được mô tả trong [quyết định kỹ thuật](decisions.md#source-files-and-approved-release-layout).

## Lý thuyết theo Word

Giáo trình có 383 đề mục, gồm 364 bài học và 19 mục điều hướng. Bảng dưới lưu phạm vi hiệu đính nguồn Word.

| Phần | Bài đã hiệu đính | Đoạn hiệu đính lũy kế | Ô bảng hiệu đính |
| --- | ---: | ---: | ---: |
| I. Định hướng và kế hoạch | 6 | 7 | 0 |
| II. Ngữ pháp | 186 | 189 | 29 |
| III. Từ vựng | 108 | 71 | 69 |
| IV. Chiến thuật 7 Part | 55 | 33 | 34 |
| V. Nguồn và cách sử dụng | 9 | 9 | 0 |

Tệp riêng `content/editorial/lesson-revisions.json` lưu mã khối, mã đề mục và nguồn đối chiếu cho từng chỉnh sửa. Với một đoạn, bản sửa giữ `originalText` và `text`. Với bảng, danh sách `cells` giữ hai giá trị này cùng chỉ số `row` và `column` tính từ 0, kể cả hàng tiêu đề. Công cụ kiểm vị trí và giá trị gốc trước khi áp dụng vào bản xem trước. `npm run content:import` tạo chỉ mục riêng `.content-audit/theory-review.json` để tra bài và các khối đã sửa. Lượt hiệu đính chưa thay thế bước duyệt nội dung độc lập trước khi mở khóa.

### Cấu trúc và tương tác bài học

364 bài có hướng dẫn học riêng trong `content/editorial/lesson-guides.json`. Mỗi hướng dẫn có mục tiêu cụ thể, hai ví dụ Anh–Việt, một lỗi hoặc kết luận sai được giải thích, và tham chiếu tới khối Word. Mã quy tắc lấy từ mã khối và bền qua các lượt hiệu đính. Mục tham khảo hướng dẫn đọc đúng loại nguồn. 19 đề mục điều hướng tiếp tục dẫn đến các mục con.

Mục 3 có timeline, nhãn thời gian và đối chiếu hai thì. Mục 4 và 4A mở từng cụm trong sơ đồ cấu trúc. Mục 9A có bảng đối chiếu V-ing, to V và V nguyên mẫu. Mục 32A tra xuyên bảy bảng họ từ. Người học mở từng hàng để đọc các dạng, nghĩa và cụm từ từ bảng Word.

Mục 40B có năm đoạn minh họa riêng với lời thoại, bản dịch và một bảng lịch cho hội thoại ba người. Kịch bản gốc, biên nhận SHA-256 và tệp audio nằm trong `content/editorial/media/theory-40b/`. Lệnh `python tools/lesson_guides.py --ffmpeg ffmpeg` dựng lại audio bằng bộ nhớ đệm Piper. Bản thu chỉ vào thư mục xem trước `.authoring` sau khi công cụ đối chiếu đủ năm mã bài, lời thoại và checksum. [Thẻ mô hình LibriTTS-R](https://huggingface.co/rhasspy/piper-voices/blob/3ec800d/en/en_US/libritts_r/medium/MODEL_CARD)

## Ngân hàng chuyên đề

`tools/export_study_exercises.py` kết hợp các câu đã biên tập với `content/editorial/study-extras.json`. Mỗi chuyên đề có hai phần `practice` và `topic-test`. Khi sửa câu, giữ nhóm dùng chung bản ghi hoặc văn bản trong cùng một phần và kiểm tra lại tính độc lập về nghĩa. So sánh mã câu và nhóm câu chưa đủ để phát hiện các biến thể chỉ khác tên, con số hoặc ngày.

Trong gói đã duyệt, đưa dẫn chứng Part 7 vào `documentEvidence` theo mã văn bản. Với đồ họa dạng bảng, đưa tiêu đề, cột và hàng từ nguồn vào `visualTable` để ứng dụng hiển thị nội dung dưới dạng bảng HTML. Ghi nhãn ảnh Part 1 riêng để tránh gợi ý đáp án trong phòng thi.

## Bộ mẫu nghiệm thu nội bộ Đề 01 và 02

Ngày 17/12/2026, chọn Đề 01 và Đề 02 làm bộ mẫu bàn giao nội bộ cho Đề 03–20, dựa trên hồ sơ biên tập hiện có. Mỗi đề có 200 câu gồm 100 câu Listening và 100 câu Reading, 54 nhóm nghe và 100 mốc trả lời. Dùng hai đề này để đối chiếu cách đặt ID, nối câu hỏi với tư liệu, ghi dẫn chứng trong lời giải và đóng gói bản nghe.

| Đề | Bản nghe ghép và cue | Ảnh và đồ họa | Dữ liệu biên tập |
| --- | --- | --- | --- |
| 01 | 44:44.434. `.content-audit/mock-01/listening-review.mp3` và `listening-review.json` trong cùng thư mục. | 6 ảnh Part 1 và 5 bảng Part 3–4 trong `content/editorial/media/mock-01/`. | Các tệp `mock-01-part-*-replacements.json`, `mock-01-part-2-completion.json`, `mock-part-2-replacements.json` và `mock-01-visual-replacements.json` trong `content/editorial/`. |
| 02 | 43:09.840. `listening.mp3`, `cues.json`, `transcript.jsonl` và `sample.mp3` trong `content/editorial/media/mock-02/received/`. | 6 ảnh Part 1 và 4 bảng Part 3–4 trong `content/editorial/media/mock-02/`. | Dùng `import-paths.json` trong `content/editorial/incoming/batch-01-mock-02/` để tra `form.json`, `answers.json` và các tư liệu. Hai lời giải sửa khi nhập được ghi trong `local-rationale-edits.json` ở cùng thư mục. |

Gói Đề 02 bổ sung 19 bản thu Flite, sáu ảnh, hai bảng, âm mẫu và bản nghe ghép dài 43:09.840 với đủ 100 mốc trả lời. Bản ghép dùng cả Flite và Piper, còn chờ nghe duyệt và xác nhận quyền. `tools/import_mock02_delivery.py` kiểm hash của tệp bàn giao, đối chiếu câu và khóa với bản nguồn, giải mã media và ghi biên nhận đường dẫn tại `content/editorial/incoming/batch-01-mock-02/`. Câu và hình chuyển về đường dẫn biên tập hiện có, bản nghe nhận từ gói được lưu ở `content/editorial/media/mock-02/received/`.

Đề 02 đã chạy đối chiếu ngoại tuyến cho 35 bản thu ở Part 2 và Part 4. Báo cáo `.content-audit/audio-transcript-review-mock-02.json` lưu 196 mốc, 102 so sánh khớp từng từ và 96 cờ để nghe rà lại. Các cờ là kết quả sàng lọc tự động.

Ảnh Part 1 được tạo bằng ImageGen tích hợp và lưu trong `content/editorial/media/mock-01/`. Bộ lệnh tạo năm ảnh mới và ghi chú chi tiết nhìn thấy nằm trong `content/editorial/mock-01-part-1-replacements.json`. Ba bảng Part 3 và hai bảng Part 4 được dựng từ dữ liệu của từng cụm. Sáu ảnh và năm bảng đã được kiểm tra trực quan và giải mã PNG. [Điều khoản của công cụ tạo ảnh](https://openai.com/policies/terms-of-use/)

## Gói nội bộ Đề 03 và 04

Ngày 17/12/2026, chốt bản bàn giao nội bộ v1 tại `content/editorial/incoming/batch-02-mocks-03-04/TOEIC-Mastery-03-04-noi-bo-v1.zip`. Biên nhận `internal-handoff.json` cùng thư mục ghi SHA-256 của gói, kết quả kiểm 150 mục trong ZIP, mã câu và đáp án của cả hai đề, cùng thứ tự 100 mốc trả lời mỗi đề. Đây là bản dùng để tham chiếu khi bàn giao Đề 03 và 04.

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

Nguồn và ghi công của gói công khai được lưu trong [credits.txt](../public/study/mocks/credits.txt). Giữ hồ sơ gốc, biên nhận, mốc nghe và giấy phép khi thay tư liệu.

## Thẻ từ vựng và phát âm

Kho có 2.877 thẻ với mã và thứ tự gốc trong 34 chủ đề. Phần bổ sung giữ ví dụ hoặc cụm dùng từ Word và thêm 266 câu cho mục 32D. Các thẻ 32F đặt phần so sánh nghĩa tiếng Việt và ví dụ tiếng Anh vào đúng trường. Nhãn từ loại lấy từ ghi chú có sẵn hoặc quy tắc theo ngữ cảnh. Thẻ về cấu tạo từ và chiến lược đọc, nghe dùng nhãn loại kiến thức. Bảng 32A cung cấp họ từ cho 558 thẻ. Có thêm 354 thẻ liên kết tới các cụm liên quan tìm được trong kho.

Tệp trong `public/study/audio/vocab/` dùng giọng Mỹ LibriTTS-R của Piper, người đọc 20. 2.567 tệp phục vụ 2.877 thẻ vì các thẻ cùng cách đọc dùng chung tệp. IPA dựa trên eSpeak NG với một số điều chỉnh từ đa nghĩa. IPA và bản ghi tổng hợp cần đối chiếu thêm nếu dùng cho đánh giá phát âm. Đổi giọng TTS trên thiết bị giữ nguyên phần IPA Mỹ.

Để dựng lại từ bản tự học hiện có, cần nguồn `content/source/`, kho biên tập và bộ đệm Piper như khi tạo bài nghe. Các thư viện nằm trong `.editorial-cache/python` gồm piper-tts, onnxruntime, numpy và imageio-ffmpeg. Dùng đúng mô hình và cấu hình đã ghi mã kiểm tra trong `tools/editorial_part2.py`.

1. Chạy `python tools/vocabulary_audio.py` để tạo các bản ghi còn thiếu. Thêm `--force` để dựng lại toàn bộ.
2. Chạy `python tools/export_vocabulary.py` để đối chiếu nguồn, bổ sung IPA, ví dụ và ghi lại danh mục checksum. Nếu thay đổi thứ tự nguồn, đối chiếu các ánh xạ theo dòng, nhất là 32D và 32E.
3. Chạy `npm run build` và `npm run audit:dist` cùng giá trị `SITE_BASE_PATH`. Kiểm tra các tệp âm thanh dư hoặc thiếu trước khi triển khai.

## Lời giải cho 93 chuyên đề

Mỗi chuyên đề có 200 câu luyện và 100 câu kiểm tra. Các gói trong `public/study/answers` giữ riêng phần chữa bài. Mỗi đáp án có `sentenceTranslationVi`, `errorCode`, `recognitionTipVi` và `contrastVi`. Mã lỗi dùng để nhóm các câu cần ôn. Các câu cùng quy tắc có thể dùng chung một ví dụ đối chiếu. Với câu hỏi từ vựng, bản dịch có thể là nghĩa của mục từ hoặc cụm cần phân biệt. Phần đọc và nghe dùng các đoạn dẫn chứng hoặc lượt thoại liên quan.

Giữ nguyên bản dịch đã có và ưu tiên dữ liệu trích từ Word. Các cụm công việc trong `tools/study_phrases.json` kết hợp với mẫu dịch trong `tools/study_templates.txt`. Phần tiếng Anh còn lại dùng mô hình Argos Anh–Việt 1.9 chạy trên máy biên tập. Nhãn `explanationSource=assisted` đánh dấu bản dịch tham khảo. Chưa có bước duyệt thủ công từng câu.

Khi bổ sung nội dung, chạy bộ xuất chuyên đề trước. Bộ xuất giữ lời giải khi đề, đáp án và dẫn chứng vẫn khớp. Với câu mới, cài `ctranslate2` và `sentencepiece` vào môi trường Python, đặt thư mục `model` và `sentencepiece.model` của gói Argos trong `.editorial-cache/translate-en_vi-1_9/`. Chạy `python tools/study_translations.py` rồi `python tools/study_explanations.py` từ thư mục dự án. Bước đầu chỉ dịch những đoạn còn thiếu trong bộ nhớ đệm. Bước sau dùng hai bảng `study_rules.txt` và `study_lexical_rules.txt` để tạo hướng dẫn và cập nhật mã băm. Trang web chỉ đọc JSON đã xuất. Quy trình kiểm tra bản build kiểm tra cả bốn trường và tập mã câu của mỗi chuyên đề.

## Bộ bổ sung và lời giải thi thử

- `tools/study_lab.py` khai thác nhãn cụm từ trong bảy mẫu câu, giữ phần luyện và kiểm tra theo nguồn. Bài xếp cụm và gán vai trò có đáp án riêng cho từng cụm. Bài sửa trật tự dùng câu kể và các phương án đảo vị trí.
- `tools/study_scenes.py` tạo 300 sơ đồ sáu đồ vật khác nhau và bản ghi bốn lựa chọn bằng Piper. Chạy công cụ này trước khi xuất lại nếu chưa có MP3. Sơ đồ rèn nghe vị trí, không mô phỏng ảnh chụp. 120 ảnh thi thử vẫn được dùng trong bộ ôn theo ảnh đề.
- `tools/mock_explanations.py` dùng câu hỏi, lựa chọn, dẫn chứng và bảng quy tắc để bổ sung mã, mẹo và ví dụ cho cả 20 đề. Các đáp án đúng được giữ nguyên. Bảng quy tắc cho phép nhiều câu cùng dạng dùng chung ví dụ. Chạy lại công cụ sau khi thay đổi dữ liệu đề.
- Đợt rà soát đã sửa 91 bản dịch chuyên đề và điều chỉnh cách ghi IPA trên 13 thẻ. `python tools/check_study_audio.py` dùng PyAV và NumPy để giải mã 3.421 tệp, kiểm tín hiệu và đối chiếu thời lượng 20 bản nghe. Kiểm tra kỹ thuật không xác nhận ngữ nghĩa, độ tự nhiên hay quyền phân phối. Việc rà từng câu, từng âm và hồ sơ ký duyệt vẫn cần người phụ trách.

## Việc còn lại

1. **Rà soát ngân hàng câu hỏi.** Đối chiếu các câu dùng chung ngữ liệu giữa luyện, kiểm tra và thi thử. Ưu tiên bản dịch hỗ trợ, câu có số, phủ định, điều kiện và đáp án dễ gây tranh cãi. Bộ ôn ảnh dùng lại 120 ảnh từ 20 đề nên chưa đo được khả năng xử lý ảnh mới.
2. **Đa dạng hóa bài luyện.** Bổ sung nhóm ba văn bản cho [Part 7](../public/study/questions/part-7.json), nhóm bốn câu cho Part 6 và thêm cách hỏi cho Part 2–4.
3. **Thi và chữa bài.** Cho làm riêng Listening hoặc Reading, tách thống kê khỏi thi trọn đề và cho nghe lại đoạn dẫn chứng sau khi nộp.
4. **Ôn theo lỗi.** Cho chọn nhiều chuyên đề, lưu thứ tự trộn theo nhóm khi mở lại phiên, lọc theo mã lỗi và đánh dấu lỗi đã khắc phục.
5. **Lộ trình học.** Lưu ngày bắt đầu ổn định, đánh giá đầu vào và gợi ý bài theo kết quả. Bổ sung bài tách cụm, nhận diện động từ hữu hạn và biến đổi câu giữ nghĩa.

Trước khi bật `include_release`, đối chiếu với nguồn Word, kiểm tra IPA, bản thu, mốc nghe và hình ảnh. Lưu sổ duyệt theo phiên bản và hồ sơ quyền phân phối theo [quy định phát hành](decisions.md#source-files-and-approved-release-layout).

## Kiểm tra lại

Từ thư mục dự án, chạy `npm run lint`, `npm test`, `npm run build` rồi `npm run audit:dist`. Đặt cùng `SITE_BASE_PATH=/TOEIC-Mastery/` cho hai lệnh cuối khi dựng GitHub Pages. Quy trình CI và các bài kiểm thử trình duyệt được cấu hình tại [validate.yml](../.github/workflows/validate.yml).

Các lệnh dưới đây dành cho máy biên tập có đủ nguồn và công cụ nghe. Bước ghép tạo lại tệp cục bộ.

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
```

Để dựng lại bảng và bản thu, cài Pillow vào `.editorial-cache/graphics-python` và dùng bộ nhớ đệm mô hình Piper của Part 2. Chạy `python tools/editorial_talks.py render --part 3 --ffmpeg ffmpeg` cho hội thoại hoặc chọn `--part 1` và `--part 4` cho các phần tương ứng.

Để chạy lại đối chiếu audio, cài `faster-whisper==1.2.1`, tải phiên bản mô hình đã ghim vào `.editorial-cache/asr/tiny.en`, rồi chạy `python tools/editorial_transcript_check.py --form all --ffmpeg ffmpeg`. Khi lưu kết quả, công cụ ghi mã SHA-256 của mô hình và từng bản thu đã đối chiếu.

Chỉ chạy `npm run content:publish` khi đã chuẩn bị bộ phát hành có hồ sơ duyệt. Website tự học sử dụng quy trình triển khai riêng trong [deploy.yml](../.github/workflows/deploy.yml).
