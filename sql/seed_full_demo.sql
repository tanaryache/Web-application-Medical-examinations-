-- =============================================================================
-- Полные тестовые данные для medosmotr (все таблицы + главная + словари)
-- =============================================================================
-- Когда выполнять: после успешного init_medosmotr.sql
-- Как: pgAdmin → Query Tool → подключение к БД medosmotr → Open этот файл → F5
--
-- ВНИМАНИЕ: скрипт ОЧИЩАТЬ и перезаполняет данные в:
--   patient, examination, medical_history_row, все dict_*, app_user
-- Таблица branch_leaf не трогается (ключи филиалов из init).
--
-- После выполнения:
--   1) Запустите backend (npm start) и фронт
--   2) Войдите на сайт — словари подтянутся из БД через GET /api/dictionaries
--   3) На главной: филиал в каталоге → список сотрудников; отметьте одну строку → табл. 2–3 из /patient/<id>
--
-- Объём данных намеренно РАЗНЫЙ (тест «Отбор» / «Отбор по колонке»):
--   филиалы: 10960=6, 10980=22, med_10960=4, med_10970=17 сотрудников; осмотров 0–6; истории 1–8 строк.
-- =============================================================================

BEGIN;

-- Очистка (одной командой из-за FK medical_history_row -> examination)
TRUNCATE TABLE medical_history_row, examination, patient RESTART IDENTITY CASCADE;
TRUNCATE TABLE dict_medical_type, dict_vaccine_kind, dict_non_vaccine_reason, dict_position RESTART IDENTITY;
DELETE FROM app_user;

-- -----------------------------------------------------------------------------
-- Пользователи (для будущей авторизации через API; пароль через pgcrypto)
-- Логин / пароль: admin / admin  и  nurse / nurse
-- -----------------------------------------------------------------------------
INSERT INTO app_user (login, password_hash, role, allowed_branch_code, full_name) VALUES
(
  'admin',
  crypt('admin', gen_salt('bf', 10)),
  'nurse_head',
  NULL,
  'Администратор (демо)'
),
(
  'nurse',
  crypt('nurse', gen_salt('bf', 10)),
  'nurse_head',
  '10960',
  'Заведующий кабинетом (демо)'
);

-- -----------------------------------------------------------------------------
-- Словарь: типы медосмотра (как на фронте TYPES_DICT_DATA + пара доп. строк)
-- -----------------------------------------------------------------------------
INSERT INTO dict_medical_type (leaf_key, mnemonic, title) VALUES
-- types_pretrip (в интерфейсе — ветка «Профосмотр» в типах)
('types_pretrip', 'ГЕПАТИТ B', 'ПРИВИВКИ ПРОТИВ ГЕПАТИТА B'),
('types_pretrip', 'ГРИПП', 'ПРИВИВКИ ПРОТИВ ГРИППА'),
('types_pretrip', 'КОРЬ', 'ПРИВИВКИ ПРОТИВ КОРИ'),
('types_pretrip', 'COVID', 'ПРИВИВКИ ПРОТИВ COVID'),
('types_pretrip', 'ДИФТЕРИЯ', 'ПРИВИВКИ ПРОТИВ ДИФТЕРИИ, КОКЛЮША'),
('types_pretrip', 'КЛЕЩЕВОЙ ЭНЦЕФАЛИТ', 'ПРИВИВКИ ПРОТИВ КЛЕЩЕВОГО ЭНЦЕФАЛИТА'),
('types_pretrip', 'ГЕПАТИТ А', 'ПРИВИВКИ ПРОТИВ ГЕПАТИТА А'),
('types_pretrip', 'ПАРОТИТ', 'ПРИВИВКИ ПРОТИВ ЭПИДЕМИЧЕСКОГО ПАРОТИТА'),
('types_pretrip', 'КРАСНУХА', 'ПРИВИВКИ ПРОТИВ КРАСНУХИ'),
('types_pretrip', 'ВЕТРЯНАЯ ОСПА', 'ПРИВИВКИ ПРОТИВ ВЕТРЯНОЙ ОСПЫ'),
('types_pretrip', 'ПНЕВМОНИЯ', 'ПРИВИВКИ ПРОТИВ ПНЕВМОКОККОВОЙ ИНФЕКЦИИ'),
('types_pretrip', 'БЦЖ', 'ПРИВИВКА БЦЖ'),
('types_pretrip', 'ДЕМО_ТБ', 'Демо: туберкулиновая проба'),
-- types_vaccination (ветка «Вакцинация»)
('types_vaccination', 'ПРОФОСМОТР', 'ПРОФОСМОТР'),
('types_vaccination', 'РЕНТГЕНОГРАФИЯ', 'РЕНТГЕНОГРАФИЯ ЛЕГКИХ'),
('types_vaccination', 'КРОВЬ НА ГЕПАТИТ С', 'КРОВЬ НА ГЕПАТИТ С'),
('types_vaccination', 'КРОВЬ НА ГЕПАТИТ В', 'КРОВЬ НА ГЕПАТИТ В'),
('types_vaccination', 'КРОВЬ НА ВИЧ', 'КРОВЬ НА ВИЧ'),
('types_vaccination', 'ДЕРМАТОВЕНЕРОЛОГ', 'ДЕРМАТОВЕНЕРОЛОГ'),
('types_vaccination', 'КАЛ НА Я/ГЛ', 'КАЛ НА ЯЙЦА ГЕЛЬМИНТОВ'),
('types_vaccination', 'ЭКГ', 'ЭЛЕКТРОКАРДИОГРАФИЯ'),
('types_vaccination', 'ДЕМО_АУДИО', 'Демо: аудиометрия');

-- Виды прививок
INSERT INTO dict_vaccine_kind (mnemonic, title) VALUES
('RV', 'RV'),
('V1', 'V1'),
('V2', 'V2'),
('V3', 'V3'),
('Кровь на АТ', 'Кровь на АТ'),
('АКДС', 'АКДС (дифтерия, столбняк, коклюш)'),
('ИПВ', 'Инактивированная полиомиелитная вакцина'),
('БЦЖ-М', 'БЦЖ-мазок (демо)'),
('Гепатит B', 'Рекомбинантная вакцина против гепатита B');

-- Причины непривитости
INSERT INTO dict_non_vaccine_reason (mnemonic, title) VALUES
('Медотвод', 'Медицинский отвод'),
('ОТКАЗ', 'Отказ от прививки'),
('ВОЗР', 'Возрастные противопоказания'),
('ВРЕМ', 'Временные противопоказания'),
('РЕАК', 'Поствакцинальная реакция'),
('АНТИТ', 'Наличие защитного уровня антител'),
('ДЕМО_ПРОЧ', 'Демо: прочие причины');

-- Должности (стоматология)
INSERT INTO dict_position (mnemonic, title) VALUES
('ВРЧ', 'Врач-стоматолог'),
('ВРЧ_ТЕР', 'Врач-стоматолог-терапевт'),
('ВРЧ_ХИР', 'Врач-стоматолог-хирург'),
('ВРЧ_ОРТ', 'Врач-ортодонт'),
('ВРЧ_ПАР', 'Врач-пародонтолог'),
('ВРЧ_ДЕТ', 'Врач-стоматолог детский'),
('ВРЧ_ОРТОП', 'Врач-ортопед'),
('ЗУБ_ТЕХ', 'Зубной техник'),
('МСС', 'Медицинская сестра стоматологического кабинета'),
('СС', 'Старшая медицинская сестра'),
('САН', 'Санитарка стоматологического кабинета'),
('РЕГ', 'Регистратор'),
('АДМ', 'Администратор стоматологии'),
('ЗАВ_ОТД', 'Заведующий стоматологическим отделением'),
('ДЕМО_ИНТ', 'Демо: интерн');

-- -----------------------------------------------------------------------------
-- Пациенты: РАЗНОЕ число по филиалам (всего 49) + разнообразные ФИО/отделы для отбора по колонке
-- -----------------------------------------------------------------------------
INSERT INTO patient (branch_code, exam_date, valid_until, last_name, first_name, middle_name, gender, age_years, position_title, department, category)
SELECT
  b.code,
  (DATE '2025-01-15' + (b.ord * 30 + gs.n) * INTERVAL '1 day')::date,
  (DATE '2026-12-31' - (gs.n % 7) * INTERVAL '1 day')::date,
  (ARRAY[
    'Артёмов', 'Борисов', 'Васильева', 'Громова', 'Дьяков', 'Емельянов', 'Жукова',
    'Захаров', 'Ильина', 'Кузнецов', 'Лебедева', 'Морозов', 'Никитин', 'Орлова'
  ])[((gs.n + b.ord * 2) % 14) + 1],
  (ARRAY['Иван', 'Пётр', 'Сергей', 'Анна', 'Мария', 'Ольга', 'Дмитрий', 'Елена'])[((gs.n + b.ord * 2 - 1) % 8) + 1],
  (ARRAY['Иванович', 'Петрович', 'Сергеевич', 'Андреевна', 'Олеговна'])[((gs.n + b.ord) % 5) + 1],
  CASE WHEN (gs.n + b.ord) % 2 = 0 THEN 'Ж' ELSE 'М' END,
  (22 + ((gs.n + b.ord * 3) % 43))::smallint,
  (
    SELECT dp.title
    FROM dict_position dp
    ORDER BY dp.id
    OFFSET ((gs.n + b.ord) % 15)
    LIMIT 1
  ),
  (ARRAY[
    'Поликлиника общая', 'Отдел вакцинации', 'Профпатология', 'Регистратура',
    'Транспорт', 'Стоматология', 'Кадровый отдел', 'Лаборатория'
  ])[((gs.n + b.ord * 3) % 8) + 1] || ' (' || b.code || ')',
  (ARRAY['Категория А', 'Категория B', 'Категория C'])[((gs.n - 1) % 3) + 1]
FROM (
  VALUES
    ('10960'::varchar(32), 0, 6),
    ('10980', 1, 22),
    ('med_10960', 2, 4),
    ('med_10970', 3, 17)
) AS b(code, ord, patients_in_branch)
CROSS JOIN LATERAL generate_series(1, b.patients_in_branch) AS gs(n);

-- Осмотры: у разных сотрудников 0…6 записей (для проверки табл. 2 при выборе строки)
INSERT INTO examination (
  patient_id, branch_code, exam_date, valid_until,
  exam_type, note, balance_minutes, series_code, result_text, vaccine_kind, non_vaccine_reason
)
SELECT
  p.id,
  p.branch_code,
  (p.exam_date + (ex.n - 1) * INTERVAL '3 day')::date,
  p.valid_until,
  mt.title,
  'Осмотр п.' || p.id::text || '-' || ex.n::text,
  (80 + ((p.id * ex.n) % 150))::smallint,
  'С-' || replace(p.branch_code, '_', '') || '-' || p.id::text || '-' || ex.n::text,
  CASE WHEN (p.id + ex.n) % 2 = 0 THEN 'Положительный' ELSE 'Отрицательный' END,
  vk.title,
  CASE
    WHEN (p.id * ex.n) % 9 = 0 THEN 'ОТКАЗ'
    WHEN (p.id * ex.n) % 9 = 1 THEN 'Медотвод'
    ELSE NULL
  END
FROM patient p
CROSS JOIN LATERAL generate_series(
  1,
  (CASE (p.id % 11)
    WHEN 0 THEN 0
    WHEN 1 THEN 1
    WHEN 2 THEN 1
    WHEN 3 THEN 2
    WHEN 4 THEN 3
    WHEN 5 THEN 1
    WHEN 6 THEN 4
    WHEN 7 THEN 5
    WHEN 8 THEN 2
    WHEN 9 THEN 1
    ELSE 6
  END)::int
) AS ex(n)
CROSS JOIN LATERAL (
  SELECT dmt.title
  FROM dict_medical_type dmt
  ORDER BY dmt.id
  OFFSET (
    ((p.id + ex.n - 1) % (SELECT COUNT(*) FROM dict_medical_type))
  )
  LIMIT 1
) AS mt
CROSS JOIN LATERAL (
  SELECT dvk.title
  FROM dict_vaccine_kind dvk
  ORDER BY dvk.id
  OFFSET (
    ((p.id * ex.n - 1) % (SELECT COUNT(*) FROM dict_vaccine_kind))
  )
  LIMIT 1
) AS vk;

-- История: 1…8 строк на сотрудника (разная «нагрузка» табл. 3)
INSERT INTO medical_history_row (
  branch_code, patient_id, examination_id, exam_date, valid_until, note, inspection_type, series_code, result_text, vaccine_kind, sort_order
)
SELECT
  e.branch_code,
  e.patient_id,
  e.id AS examination_id,
  (e.exam_date + (s.n - 1) * INTERVAL '7 day')::date,
  (e.valid_until + (s.n - 1) * INTERVAL '7 day')::date,
  'История осмотра ' || e.id::text || '/' || s.n::text,
  e.exam_type,
  'H-' || replace(replace(e.branch_code, 'med_', ''), '_', '') || '-' || e.patient_id::text || '-' || e.id::text || '-' || s.n::text,
  CASE WHEN (e.id + s.n) % 3 = 0 THEN 'Отрицательный' ELSE 'Положительный' END,
  e.vaccine_kind,
  s.n
FROM examination e
CROSS JOIN LATERAL generate_series(1, (CASE (e.id % 4) WHEN 0 THEN 1 WHEN 1 THEN 2 WHEN 2 THEN 3 ELSE 4 END)) AS s(n);

COMMIT;
