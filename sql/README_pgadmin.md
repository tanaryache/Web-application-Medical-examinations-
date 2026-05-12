# Создание базы medosmotr в pgAdmin 4

## 1. Открыть pgAdmin 4

Подключитесь к серверу **PostgreSQL** (мастер-пароль, который задавали при установке).

## 2. Создать базу данных

1. В дереве слева: **Servers** → ваш сервер → **Databases**.
2. Правый клик по **Databases** → **Create** → **Database…**
3. Поле **Database**: `medosmotr`
4. **Owner**: можно оставить `postgres` (для учёбы) или свой пользователь.
5. **Save**.

## 3. Выполнить SQL-скрипт

1. Раскройте **Databases** → **medosmotr**.
2. Правый клик по **medosmotr** → **Query Tool** (или меню **Tools → Query Tool**).
3. **File → Open** → выберите файл `init_medosmotr.sql` из папки `sql` проекта.
4. Нажмите **▶ Execute** (F5).

Внизу в **Messages** должно быть **Success** без ошибок.

## 4. Проверить таблицы

1. Правый клик **medosmotr** → **Refresh**.
2. **Schemas → public → Tables** — должны появиться, например:
   - `branch_leaf`, `app_user`, `patient`, `examination`, `medical_history_row`
   - `dict_medical_type`, `dict_vaccine_kind`, `dict_non_vaccine_reason`, `dict_position`

Можно открыть таблицу **branch_leaf**: правый клик → **View/Edit Data → All Rows** — там 4 строки с кодами филиалов.

## 5. (Опционально) Тестовые данные для сайта и API

- **`seed_full_demo.sql`** — **рекомендуется**: все филиалы каталога, все словари, пользователи `app_user`; перед вставкой **очищает** соответствующие таблицы (можно запускать повторно).
- **`seed_demo_data.sql`** — только несколько строк для филиала **10960**, без полной очистки (повторный запуск может дублировать строки).

Пошагово «как обновить данные в БД под проект»: см. **`ОБНОВЛЕНИЕ_ДАННЫХ_В_БД.md`** в этой же папке `sql`.

## 6. Если скрипт упал с ошибкой

| Сообщение | Что сделать |
|-----------|-------------|
| `database "medosmotr" does not exist` | Сначала создайте БД (шаг 2). Скрипт выполняйте, будучи подключённым **к medosmotr**, не к `postgres`. |
| `extension "pgcrypto" is not available` | В установщике Postgres отметьте **PostgreSQL Server** и контрибуты; либо в Query Tool другой БД выполните `CREATE EXTENSION pgcrypto` от суперпользователя. |
| Ошибка у триггера `set_updated_at` | Убедитесь, что версия PostgreSQL ≥ 11. При необходимости удалите блок `CREATE TRIGGER` в конце файла — таблицы всё равно создадутся. |

## 7. Строка подключения для бэкенда

Формат:

```text
postgresql://ИМЯ_ПОЛЬЗОВАТЕЛЯ:ПАРОЛЬ@localhost:5432/medosmotr
```

Пользователь по умолчанию часто `postgres`, порт `5432`, если не меняли.

---

Дальше: поднять API в папке **`backend/`** (см. `backend/README.md`), задать `DATABASE_URL` в `.env`, запустить `npm start` и открыть фронт через локальный сервер (не `file://`).
