-- Синхронизирует типы медосмотров в таблицах examination и medical_history_row
-- с наименованиями из словаря dict_medical_type.
--
-- Используйте, если не хотите полностью перезаливать seed_full_demo.sql.

WITH dict AS (
  SELECT
    id,
    title,
    ROW_NUMBER() OVER (ORDER BY id) AS rn,
    COUNT(*) OVER () AS cnt
  FROM dict_medical_type
),
mapped_exam AS (
  SELECT
    e.id AS examination_id,
    d.title AS new_type
  FROM examination e
  JOIN dict d
    ON d.rn = ((e.id - 1) % d.cnt) + 1
)
UPDATE examination e
SET exam_type = m.new_type
FROM mapped_exam m
WHERE e.id = m.examination_id;

-- История берёт тип из связанного осмотра.
UPDATE medical_history_row h
SET inspection_type = e.exam_type
FROM examination e
WHERE h.examination_id = e.id;
