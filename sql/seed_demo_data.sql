-- Минимальные демо-данные (только филиал 10960). Выполнить один раз в БД medosmotr.
-- Требуются таблицы из init_medosmotr.sql
--
-- Полный набор по всем филиалам и словарям: см. seed_full_demo.sql

-- Пациенты
INSERT INTO patient (branch_code, exam_date, valid_until, last_name, first_name, middle_name, gender, age_years, position_title, department, category) VALUES
('10960', '2026-01-10', '2026-01-10', 'Иванов', 'Иван', 'Иванович', 'M', 34, 'Врач терапевт', 'Поликлиника 1', 'Категория А'),
('10960', '2026-02-05', '2026-02-05', 'Петров', 'Пётр', 'Сергеевич', 'M', 41, 'Медсестра', 'Отделение вакцинации', 'Категория В');

-- Осмотры (patient_id = первые два id из вставки выше — при повторном запуске скрипта id могут сдвинуться;
-- проще вставить через подзапрос по фамилии)
INSERT INTO examination (patient_id, branch_code, exam_date, valid_until, exam_type, note, balance_minutes, series_code, result_text, vaccine_kind, non_vaccine_reason)
SELECT p.id, '10960', '2026-01-10', '2026-01-10', 'Плановый', 'Осмотр', 180, 'С-10960', 'Положительный', 'Виды прививок A', 'Причина X'
FROM patient p WHERE p.branch_code = '10960' AND p.last_name = 'Иванов' LIMIT 1;

INSERT INTO examination (patient_id, branch_code, exam_date, valid_until, exam_type, note, balance_minutes, series_code, result_text, vaccine_kind, non_vaccine_reason)
SELECT p.id, '10960', '2026-02-05', '2026-02-05', 'Плановый', 'Осмотр', 165, 'С-22005', 'Положительный', 'Виды прививок B', 'Причина Y'
FROM patient p WHERE p.branch_code = '10960' AND p.last_name = 'Петров' LIMIT 1;

-- История (таблица 3) — по одному сотруднику
INSERT INTO medical_history_row (branch_code, patient_id, examination_id, exam_date, valid_until, note, inspection_type, series_code, result_text, vaccine_kind, sort_order)
SELECT '10960', p.id, e.id, '2025-12-01', '2026-12-01', 'Запись из БД', 'Плановый', 'С-951', 'Положительный', 'Виды прививок A', 1
FROM patient p
JOIN examination e ON e.patient_id = p.id AND e.branch_code = p.branch_code
WHERE p.branch_code = '10960' AND p.last_name = 'Иванов'
ORDER BY e.id
LIMIT 1;

INSERT INTO medical_history_row (branch_code, patient_id, examination_id, exam_date, valid_until, note, inspection_type, series_code, result_text, vaccine_kind, sort_order)
SELECT '10960', p.id, e.id, '2025-11-10', '2026-11-10', 'Вторая строка', 'Плановый', 'С-952', 'Положительный', 'Виды прививок B', 1
FROM patient p
JOIN examination e ON e.patient_id = p.id AND e.branch_code = p.branch_code
WHERE p.branch_code = '10960' AND p.last_name = 'Петров'
ORDER BY e.id
LIMIT 1;
