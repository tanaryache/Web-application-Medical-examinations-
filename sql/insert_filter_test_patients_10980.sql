-- Добавляет много тестовых сотрудников в филиал 10980
-- с разными датами "Период с" / "Период по" для проверки отбора по диапазону.
--
-- Как запускать:
-- 1) pgAdmin -> ваша БД -> Query Tool
-- 2) Выполнить этот файл (F5)
--
-- Что делает:
-- - добавляет 120 сотрудников в branch_code = '10980'
-- - exam_date распределяется с шагом 17 дней (широкий разброс)
-- - valid_until = exam_date + 180..939 дней (разная длина периода)
-- - должность берётся циклически из dict_position.title
--
-- Безопасность:
-- - существующих сотрудников не удаляет
-- - тестовые записи легко найти по фамилии "Тестов_***"

WITH dict AS (
  SELECT
    id,
    title,
    ROW_NUMBER() OVER (ORDER BY id) AS rn,
    COUNT(*) OVER () AS cnt
  FROM dict_position
),
src AS (
  SELECT
    g AS n,
    DATE '2022-01-01' + ((g - 1) * 17) AS d_from,
    DATE '2022-01-01' + ((g - 1) * 17) + (180 + (g % 760)) AS d_to
  FROM generate_series(1, 120) AS g
)
INSERT INTO patient (
  branch_code,
  exam_date,
  valid_until,
  last_name,
  first_name,
  middle_name,
  gender,
  age_years,
  position_title,
  department,
  category
)
SELECT
  '10980' AS branch_code,
  s.d_from AS exam_date,
  s.d_to AS valid_until,
  'Тестов_' || LPAD(s.n::text, 3, '0') AS last_name,
  'Сотрудник' || s.n::text AS first_name,
  'Фильтрович' AS middle_name,
  CASE WHEN s.n % 2 = 0 THEN 'М' ELSE 'Ж' END AS gender,
  (20 + (s.n % 43))::smallint AS age_years,
  COALESCE(
    (
      SELECT d.title
      FROM dict d
      WHERE d.rn = ((s.n - 1) % NULLIF(d.cnt, 0)) + 1
      LIMIT 1
    ),
    'Сотрудник'
  ) AS position_title,
  CASE (s.n % 6)
    WHEN 0 THEN 'Терапевтическое'
    WHEN 1 THEN 'Хирургическое'
    WHEN 2 THEN 'Ортопедическое'
    WHEN 3 THEN 'Детское'
    WHEN 4 THEN 'Рентген'
    ELSE 'Стерилизационная'
  END AS department,
  CASE (s.n % 4)
    WHEN 0 THEN 'А'
    WHEN 1 THEN 'Б'
    WHEN 2 THEN 'В'
    ELSE 'Г'
  END AS category
FROM src s;

-- Быстрая проверка результата:
-- SELECT branch_code, COUNT(*) FROM patient WHERE branch_code = '10980' GROUP BY branch_code;
-- SELECT id, exam_date, valid_until, last_name, first_name
-- FROM patient
-- WHERE branch_code = '10980' AND last_name LIKE 'Тестов_%'
-- ORDER BY id DESC
-- LIMIT 20;

-- При необходимости удалить только эти тестовые записи:
-- DELETE FROM patient
-- WHERE branch_code = '10980'
--   AND last_name LIKE 'Тестов_%';
