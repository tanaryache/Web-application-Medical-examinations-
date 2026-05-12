-- Синхронизирует виды прививок в таблицах examination и medical_history_row
-- с наименованиями из словаря dict_vaccine_kind.
--
-- Используйте, если не хотите полностью перезаливать seed_full_demo.sql.

WITH dict AS (
  SELECT
    id,
    title,
    ROW_NUMBER() OVER (ORDER BY id) AS rn,
    COUNT(*) OVER () AS cnt
  FROM dict_vaccine_kind
),
mapped_exam AS (
  SELECT
    e.id AS examination_id,
    d.title AS new_kind
  FROM examination e
  JOIN dict d
    ON d.rn = ((e.id - 1) % d.cnt) + 1
)
UPDATE examination e
SET vaccine_kind = m.new_kind
FROM mapped_exam m
WHERE e.id = m.examination_id;

-- История берёт вид прививки из связанного осмотра.
UPDATE medical_history_row h
SET vaccine_kind = e.vaccine_kind
FROM examination e
WHERE h.examination_id = e.id;
