-- Синхронизирует должности в таблице patient
-- с наименованиями из словаря dict_position.
--
-- Используйте, если не хотите полностью перезаливать seed_full_demo.sql.

WITH dict AS (
  SELECT
    id,
    title,
    ROW_NUMBER() OVER (ORDER BY id) AS rn,
    COUNT(*) OVER () AS cnt
  FROM dict_position
),
mapped AS (
  SELECT
    p.id AS patient_id,
    d.title AS new_title
  FROM patient p
  JOIN dict d
    ON d.rn = ((p.id - 1) % d.cnt) + 1
)
UPDATE patient p
SET position_title = m.new_title
FROM mapped m
WHERE p.id = m.patient_id;
