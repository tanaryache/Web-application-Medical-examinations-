-- Добавляет привязку пользователя к одному филиалу (опционально).
-- Выполнить один раз в БД medosmotr, если база уже создана ранее.

ALTER TABLE app_user
  ADD COLUMN IF NOT EXISTS allowed_branch_code VARCHAR(32);

DO $$
BEGIN
  -- FK добавляем отдельным блоком, чтобы не падать, если уже существует.
  ALTER TABLE app_user
    ADD CONSTRAINT app_user_allowed_branch_fk
    FOREIGN KEY (allowed_branch_code) REFERENCES branch_leaf (code) ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN
    NULL;
END $$;

-- Пример привязки demo-пользователя nurse к филиалу 10960:
UPDATE app_user SET allowed_branch_code = '10960' WHERE login = 'nurse';

