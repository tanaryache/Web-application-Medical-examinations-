-- Добавляет связь истории прохождения (табл. 3) с сотрудником (patient).
-- Выполнить в pgAdmin один раз на существующей БД, если init_medosmotr.sql был старый.
-- После ALTER перезаполните medical_history_row (seed_full_demo.sql) или вручную проставьте patient_id.

ALTER TABLE medical_history_row
  ADD COLUMN IF NOT EXISTS patient_id BIGINT REFERENCES patient (id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_medical_history_patient ON medical_history_row (patient_id);
