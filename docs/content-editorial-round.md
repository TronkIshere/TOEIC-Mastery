# Quy trình biên tập và kiểm tra nội dung

[Tính năng đang mở](../README.md) · [Lộ trình nâng cấp TOEIC 900+](roadmap-900.md) · [Hồ sơ các đợt nhập và nghiệm thu](https://github.com/TronkIshere/TOEIC-Mastery/blob/877d0287d20808cafbcde42fb59f2be53f03919a/docs/content-editorial-round.md)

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

## Đề thi thử

Đề 01 và 02 là mẫu nghiệm thu nội bộ. Đề 03–04 và 05–20 được nhập theo hai đợt. Tệp đang chạy nằm trong `public/study/mocks/mock-NN/`. Xem [nguồn và ghi công](../public/study/mocks/credits.txt) và hồ sơ đợt nhập ở đầu trang khi cần truy lại bản gốc.

Mỗi đề có 100 câu nghe và 100 câu đọc. Khi sửa, đối chiếu `exam.json` với `answers.json`, ảnh, bảng, bản ghi và 100 mốc trả lời. Kiểm tra lại mã lỗi, bản dịch và dẫn chứng sau khi thay nội dung. Giữ hồ sơ rà âm thanh của Đề 03–04 để nghe lại các đoạn bị công cụ nhận dạng đánh dấu.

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

## 610 câu bổ sung

| Bộ | Luyện | Kiểm tra | Dạng bài |
| --- | ---: | ---: | --- |
| `structure-lab` | 200 | 100 | Part 5, điền từ theo cấu trúc câu |
| `structure-patterns` | 7 | 3 | Part 5, tổng hợp bảy mẫu câu |
| `part-1-scenes` | 200 | 100 | Part 1, nghe bốn mô tả và chọn câu khớp với ảnh |

Phần **Học cấu trúc** vẫn cho phân tích từng cụm. Ba bộ trên lưu câu hỏi và lời giải riêng ở `public/study/questions/` và `public/study/answers/`. Giữ mã câu, nhóm luyện hoặc kiểm tra và khóa `archive-*.json` cho phiên đã bắt đầu trước khi đổi nội dung.

Ảnh Part 1 có [ghi công và giấy phép từng ảnh](../public/study/photos/part-1-scenes/credits.txt). Khi sửa lời đọc, đồng bộ bốn lựa chọn, lời thoại và bản dịch. Dùng `python tools/study_scenes.py --force` để tạo lại toàn bộ bản ghi hiện hành bằng Piper. Giữ các tệp âm thanh cũ cho phiên đã lưu.

Chạy `python tools/study_lab.py` để cập nhật danh mục và mã kiểm tra tệp. Dùng `python tools/check_study_audio.py` với PyAV và NumPy để kiểm tín hiệu và thời lượng. Người biên tập vẫn cần đối chiếu nội dung, độ tự nhiên của giọng đọc và quyền phân phối trước khi bật `include_release`.

## Việc còn lại

Xem [các hạng mục nâng cấp nội dung, hiệu năng và kiến trúc](roadmap-900.md).

## Kiểm tra lại

Từ thư mục dự án, chạy `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` rồi `npm run audit:dist`. Đặt cùng `SITE_BASE_PATH=/TOEIC-Mastery/` cho hai lệnh cuối khi dựng GitHub Pages. Quy trình CI và các bài kiểm thử trình duyệt được cấu hình tại [validate.yml](../.github/workflows/validate.yml).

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
