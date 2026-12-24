-- draft: đáp án nháp chưa duyệt; unsure: nháp và không chắc; null: giáo viên đã nhập hoặc xác nhận.
alter table question_answers add column review text check (review in ('draft','unsure'));
