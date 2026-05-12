-- =============================================================================
-- Медосмотр / картотека — начальная схема PostgreSQL под дипломный фронтенд
-- =============================================================================
-- Перед запуском в pgAdmin:
--   1) Создайте пустую базу: medosmotr (см. README_pgadmin.md)
--   2) Подключитесь к базе medosmotr → Tools → Query Tool
--   3) Откройте этот файл и выполните (F5)
-- =============================================================================

-- Расширение для UUID (пригодится для сессий и публичных id)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- Листья каталога главного экрана (10960, 10980, med_10960, med_10970)
-- -----------------------------------------------------------------------------
CREATE TABLE branch_leaf (
    code        VARCHAR(32) PRIMARY KEY,
    title       TEXT NOT NULL
);

INSERT INTO branch_leaf (code, title) VALUES
    ('10960', 'Филиал 10960'),
    ('10980', 'Филиал 10980'),
    ('med_10960', 'Мед. служба 10960'),
    ('med_10970', 'Мед. служба 10970')
ON CONFLICT (code) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Пользователи (вход на сайт; пароль в приложении хранить только как хеш)
-- -----------------------------------------------------------------------------
CREATE TABLE app_user (
    id              BIGSERIAL PRIMARY KEY,
    login           VARCHAR(100) NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    role            VARCHAR(50) NOT NULL DEFAULT 'nurse_head',
    -- Если задано, пользователь может работать только с этим филиалом (код из branch_leaf).
    allowed_branch_code VARCHAR(32) REFERENCES branch_leaf (code) ON UPDATE CASCADE,
    full_name       TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_app_user_login ON app_user (login);

-- Тестового пользователя добавьте из бэкенда после генерации bcrypt-хеша пароля.
-- Пример поля password_hash (bcrypt для слова "demo"): сгенерируйте в Node/Python и вставьте вручную.

-- -----------------------------------------------------------------------------
-- Картотека (таблица 1 на главной): человек + должность + отдел + категория
-- -----------------------------------------------------------------------------
CREATE TABLE patient (
    id              BIGSERIAL PRIMARY KEY,
    branch_code     VARCHAR(32) NOT NULL REFERENCES branch_leaf (code) ON UPDATE CASCADE,
    exam_date       DATE,
    valid_until     DATE,
    last_name       VARCHAR(100),
    first_name      VARCHAR(100),
    middle_name     VARCHAR(100),
    gender          CHAR(1),
    age_years       SMALLINT,
    position_title  TEXT,
    department      TEXT,
    category        TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_patient_branch ON patient (branch_code);

-- -----------------------------------------------------------------------------
-- Запись осмотра / тип (таблица 2 — упрощённо одна строка на «визит в карточку»)
-- -----------------------------------------------------------------------------
CREATE TABLE examination (
    id                  BIGSERIAL PRIMARY KEY,
    patient_id          BIGINT NOT NULL REFERENCES patient (id) ON DELETE CASCADE,
    branch_code         VARCHAR(32) NOT NULL REFERENCES branch_leaf (code) ON UPDATE CASCADE,
    exam_date           DATE,
    valid_until         DATE,
    exam_type           TEXT,
    note                TEXT,
    balance_minutes     SMALLINT,
    series_code         TEXT,
    result_text         TEXT,
    vaccine_kind        TEXT,
    non_vaccine_reason  TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_examination_patient ON examination (patient_id);
CREATE INDEX idx_examination_branch ON examination (branch_code);

-- -----------------------------------------------------------------------------
-- История прохождения (таблица 3): отдельные строки по филиалу каталога
-- -----------------------------------------------------------------------------
CREATE TABLE medical_history_row (
    id                  BIGSERIAL PRIMARY KEY,
    branch_code         VARCHAR(32) NOT NULL REFERENCES branch_leaf (code) ON UPDATE CASCADE,
    patient_id          BIGINT REFERENCES patient (id) ON DELETE CASCADE,
    examination_id      BIGINT REFERENCES examination (id) ON DELETE CASCADE,
    exam_date           DATE,
    valid_until         DATE,
    note                TEXT,
    inspection_type     TEXT,
    series_code         TEXT,
    result_text         TEXT,
    vaccine_kind        TEXT,
    sort_order          INT NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_medical_history_branch ON medical_history_row (branch_code);
CREATE INDEX idx_medical_history_patient ON medical_history_row (patient_id);
CREATE INDEX idx_medical_history_exam ON medical_history_row (examination_id);

-- -----------------------------------------------------------------------------
-- Справочники (соответствуют страницам «Словари»; можно наполнять из админки)
-- -----------------------------------------------------------------------------

-- Типы медосмотра: лист каталога types_pretrip / types_vaccination
CREATE TABLE dict_medical_type (
    id          BIGSERIAL PRIMARY KEY,
    leaf_key    VARCHAR(32) NOT NULL CHECK (leaf_key IN ('types_pretrip', 'types_vaccination')),
    mnemonic    TEXT NOT NULL,
    title       TEXT NOT NULL,
    UNIQUE (leaf_key, mnemonic)
);

CREATE INDEX idx_dict_medical_type_leaf ON dict_medical_type (leaf_key);

-- Виды прививок
CREATE TABLE dict_vaccine_kind (
    id          BIGSERIAL PRIMARY KEY,
    mnemonic    TEXT NOT NULL UNIQUE,
    title       TEXT NOT NULL
);

-- Причины непривитости
CREATE TABLE dict_non_vaccine_reason (
    id          BIGSERIAL PRIMARY KEY,
    mnemonic    TEXT NOT NULL UNIQUE,
    title       TEXT NOT NULL
);

-- Должности (стоматология)
CREATE TABLE dict_position (
    id          BIGSERIAL PRIMARY KEY,
    mnemonic    TEXT NOT NULL UNIQUE,
    title       TEXT NOT NULL
);

-- -----------------------------------------------------------------------------
-- Триггер: обновление updated_at у patient
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_patient_updated ON patient;
CREATE TRIGGER trg_patient_updated
    BEFORE UPDATE ON patient
    FOR EACH ROW EXECUTE PROCEDURE set_updated_at();

COMMENT ON TABLE branch_leaf IS 'Ключи каталога главной страницы (как в app.js CATALOG_LEAF_KEYS)';
COMMENT ON TABLE patient IS 'Картотека — таблица 1';
COMMENT ON TABLE examination IS 'Данные осмотра — близко к таблице 2';
COMMENT ON TABLE medical_history_row IS 'История прохождения — таблица 3, с привязкой к сотруднику (patient_id) и строке осмотра (examination_id)';
