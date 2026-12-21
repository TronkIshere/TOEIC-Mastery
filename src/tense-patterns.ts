type Form = [pattern: string, english: string, vietnamese: string];
export type Forms = [positive: Form, negative: Form, question: Form];
export type Tense = { forms: Forms; be?: Forms; note: string };

const tenses: Record<string, Tense> = {
  '3.1': {
    forms: [
      ['S + V(s/es)', 'The branch opens at eight.', 'Chi nhánh mở cửa lúc tám giờ.'],
      ['S + do/does + not + V', 'The branch does not open on Sundays.', 'Chi nhánh không mở cửa vào Chủ nhật.'],
      ['Do/Does + S + V?', 'Does the branch open on Saturdays?', 'Chi nhánh có mở cửa vào thứ Bảy không?'],
    ],
    be: [
      ['S + am/is/are + …', 'The desks are ready.', 'Các bàn làm việc đã sẵn sàng.'],
      ['S + am/is/are + not + …', 'The desks are not ready.', 'Các bàn làm việc chưa sẵn sàng.'],
      ['Am/Is/Are + S + …?', 'Are the desks ready?', 'Các bàn làm việc đã sẵn sàng chưa?'],
    ],
    note: 'Với he, she, it hoặc danh từ số ít, thêm -s/-es ở câu khẳng định. Sau does dùng V. Với be, dùng I am, he/she/it is và you/we/they are.',
  },
  '3.2': {
    forms: [
      ['S + am/is/are + V-ing', 'Linh is checking the figures.', 'Linh đang kiểm tra các số liệu.'],
      ['S + am/is/are + not + V-ing', 'Linh is not checking the figures.', 'Linh không kiểm tra các số liệu lúc này.'],
      ['Am/Is/Are + S + V-ing?', 'Is Linh checking the figures?', 'Linh có đang kiểm tra các số liệu không?'],
    ],
    note: 'Chia be theo chủ ngữ. Dùng I am, he/she/it is, you/we/they are. Giữ nguyên dạng V-ing trong cả ba câu.',
  },
  '3.3': {
    forms: [
      ['S + have/has + V3', 'The supplier has sent the invoice.', 'Nhà cung cấp đã gửi hóa đơn.'],
      ['S + have/has + not + V3', 'The supplier has not sent the invoice yet.', 'Nhà cung cấp vẫn chưa gửi hóa đơn.'],
      ['Have/Has + S + V3?', 'Has the supplier sent the invoice yet?', 'Nhà cung cấp đã gửi hóa đơn chưa?'],
    ],
    note: 'Dùng has với ngôi thứ ba số ít, have với các chủ ngữ còn lại. Send có dạng V3 là sent.',
  },
  '3.4': {
    forms: [
      ['S + have/has + been + V-ing', 'We have been testing the app since Monday.', 'Chúng tôi đã liên tục thử nghiệm ứng dụng từ thứ Hai đến nay.'],
      ['S + have/has + not + been + V-ing', 'We have not been testing the app lately.', 'Gần đây chúng tôi không thử nghiệm ứng dụng.'],
      ['Have/Has + S + been + V-ing?', 'Have you been testing the app since Monday?', 'Bạn đã thử nghiệm ứng dụng từ thứ Hai đến giờ phải không?'],
    ],
    note: 'Giữ been trước V-ing. Dùng since với mốc bắt đầu và for với khoảng thời gian.',
  },
  '3.5': {
    forms: [
      ['S + V2', 'Mai wrote the report yesterday.', 'Mai đã viết báo cáo hôm qua.'],
      ['S + did not + V', 'Mai did not write the report yesterday.', 'Hôm qua Mai không viết báo cáo.'],
      ['Did + S + V?', 'Did Mai write the report yesterday?', 'Hôm qua Mai có viết báo cáo không?'],
    ],
    be: [
      ['S + was/were + …', 'The office was closed.', 'Văn phòng lúc đó đóng cửa.'],
      ['S + was/were + not + …', 'The office was not closed.', 'Văn phòng lúc đó không đóng cửa.'],
      ['Was/Were + S + …?', 'Was the office closed?', 'Lúc đó văn phòng có đóng cửa không?'],
    ],
    note: 'Sau did, dùng write thay cho wrote. Với be, dùng I/he/she/it was và you/we/they were.',
  },
  '3.6': {
    forms: [
      ['S + was/were + V-ing', 'They were unloading the truck at noon.', 'Lúc trưa họ đang dỡ hàng từ xe tải.'],
      ['S + was/were + not + V-ing', 'They were not unloading the truck at noon.', 'Lúc trưa họ không dỡ hàng từ xe tải.'],
      ['Was/Were + S + V-ing?', 'Were they unloading the truck at noon?', 'Lúc trưa họ có đang dỡ hàng từ xe tải không?'],
    ],
    note: 'Dùng was với I, he, she, it và were với you, we, they. Mốc thời gian nằm trong lúc hành động đang diễn ra.',
  },
  '3.7': {
    forms: [
      ['S + had + V3', 'The train had left when we arrived.', 'Khi chúng tôi đến, tàu đã rời ga.'],
      ['S + had not + V3', 'The train had not left when we arrived.', 'Khi chúng tôi đến, tàu vẫn chưa rời ga.'],
      ['Had + S + V3?', 'Had the train left when you arrived?', 'Khi bạn đến, tàu đã rời ga chưa?'],
    ],
    note: 'Dùng had cho mọi chủ ngữ. Việc tàu rời ga được xét trước mốc chúng tôi đến ga.',
  },
  '3.8': {
    forms: [
      ['S + had + been + V-ing', 'We had been waiting for an hour when the bus came.', 'Khi xe buýt đến, chúng tôi đã đợi được một giờ.'],
      ['S + had not + been + V-ing', 'We had not been waiting long when the bus came.', 'Khi xe buýt đến, chúng tôi mới đợi được một lúc.'],
      ['Had + S + been + V-ing?', 'Had you been waiting long when the bus came?', 'Khi xe buýt đến, bạn đã đợi lâu chưa?'],
    ],
    note: 'Had been + V-ing nhấn mạnh quá trình kéo dài đến một mốc trong quá khứ.',
  },
  '3.9': {
    forms: [
      ['S + will + V', 'I will call the client tomorrow.', 'Tôi sẽ gọi cho khách hàng vào ngày mai.'],
      ['S + will not + V', 'I will not call the client tomorrow.', 'Ngày mai tôi sẽ không gọi cho khách hàng.'],
      ['Will + S + V?', 'Will you call the client tomorrow?', 'Ngày mai bạn sẽ gọi cho khách hàng chứ?'],
    ],
    note: 'Sau will, dùng động từ nguyên mẫu không có to, kể cả be. Will not có thể viết tắt thành won’t.',
  },
  '3.10': {
    forms: [
      ['S + will + be + V-ing', 'I will be interviewing candidates at ten tomorrow.', 'Lúc mười giờ ngày mai tôi sẽ đang phỏng vấn ứng viên.'],
      ['S + will not + be + V-ing', 'I will not be interviewing candidates at ten tomorrow.', 'Lúc mười giờ ngày mai tôi sẽ không phỏng vấn ứng viên.'],
      ['Will + S + be + V-ing?', 'Will you be interviewing candidates at ten tomorrow?', 'Lúc mười giờ ngày mai bạn có đang phỏng vấn ứng viên không?'],
    ],
    note: 'Dùng be nguyên mẫu sau will và thêm -ing vào động từ chính để diễn tả việc đang diễn ra tại mốc tương lai.',
  },
  '3.11': {
    forms: [
      ['S + will + have + V3', 'We will have finished the audit by Friday.', 'Chậm nhất là thứ Sáu, chúng tôi sẽ hoàn tất việc kiểm toán.'],
      ['S + will not + have + V3', 'We will not have finished the audit by Friday.', 'Đến thứ Sáu, chúng tôi vẫn sẽ chưa hoàn tất việc kiểm toán.'],
      ['Will + S + have + V3?', 'Will you have finished the audit by Friday?', 'Đến thứ Sáu bạn sẽ hoàn tất việc kiểm toán chứ?'],
    ],
    note: 'Luôn dùng have sau will, ngay cả với chủ ngữ số ít. By Friday đặt hạn hoàn tất vào thứ Sáu.',
  },
  '3.12': {
    forms: [
      ['S + will + have + been + V-ing', 'By June, An will have been working here for five years.', 'Đến tháng Sáu, An sẽ làm việc ở đây được năm năm.'],
      ['S + will not + have + been + V-ing', 'By June, An will not have been working here for a full year yet.', 'Đến tháng Sáu, An vẫn chưa làm việc ở đây đủ một năm.'],
      ['Will + S + have + been + V-ing?', 'Will An have been working here for five years by June?', 'Đến tháng Sáu, An sẽ làm việc ở đây được năm năm phải không?'],
    ],
    note: 'Giữ đủ have been trước V-ing. By June là mốc nhìn lại, còn for five years là thời lượng của quá trình.',
  },
};

export const formNames = ['Khẳng định', 'Phủ định', 'Nghi vấn'];
export function tenseFormula(code?: string | null): Tense | undefined {
  return code ? tenses[code] : undefined;
}
