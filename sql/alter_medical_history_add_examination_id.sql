-- Добавляет привязку истории к конкретной строке таблицы 2 (examination).
-- Запускать один раз для уже существующей БД.

ALTER TABLE medical_history_row
ADD COLUMN IF NOT EXISTS examination_id BIGINT REFERENCES examination (id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_medical_history_exam ON medical_history_row (examination_id);

-- Базовый backfill для старых данных:
-- если у строки истории ещё нет examination_id, берём первый осмотр сотрудника в этом филиале.
WITH first_exam AS (
  SELECT DISTINCT ON (e.patient_id, e.branch_code)
    e.patient_id,
    e.branch_code,
    e.id AS examination_id
  FROM examination e
  ORDER BY e.patient_id, e.branch_code, e.id
)
UPDATE medical_history_row h
SET examination_id = f.examination_id
FROM first_exam f
WHERE h.examination_id IS NULL
  AND h.patient_id = f.patient_id
  AND h.branch_code = f.branch_code;
