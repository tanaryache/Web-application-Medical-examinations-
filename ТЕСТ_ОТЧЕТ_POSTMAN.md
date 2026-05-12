# Тест‑отчёт по API (Postman)

## 1 Цель и объём тестирования
Цель — подтвердить работоспособность REST API веб‑приложения «Медосмотры» и соответствие ключевым требованиям (авторизация, справочники, операции с историей, обработка ошибок).

Тестирование выполнено с использованием Postman, по наборам запросов к API `http://localhost:3000`.

## 2 Окружение
- Клиент: Postman (ручной прогон коллекции).
- Сервер: Node.js/Express (`backend/server.mjs`).
- База данных: PostgreSQL (подключение через `DATABASE_URL`).
- Учетные данные для входа: `admin/admin`.

## 3 Результаты тестирования (сводная таблица)
| ID | Проверка | Endpoint / метод | Ожидаемый результат | Факт |
|---|---|---|---|---|
| API‑HLT‑01 | Доступность сервиса и БД | `GET /api/health` | 200, `ok=true`, `database=true` | Пройдено |
| API‑IDX‑01 | Актуальность списка endpoint'ов | `GET /api` | 200, присутствует `DELETE /api/dictionaries` | Пройдено |
| API‑AUTH‑01 | Успешный вход | `POST /api/login` | 200, `ok=true`, возвращается `user.id` | Пройдено |
| API‑AUTH‑02 | Ошибка входа | `POST /api/login` | 401, сообщение об ошибке | Пройдено |
| API‑DICT‑01 | Получение справочников | `GET /api/dictionaries` | 200, возвращаются наборы словарей | Пройдено |
| API‑DICT‑02 | Добавление записи в словарь | `POST /api/dictionaries` | 201, запись добавлена | Пройдено |
| API‑DICT‑03 | Защита от дублей | `POST /api/dictionaries` | 409 при повторном `mnemonic` | Пройдено |
| API‑DICT‑04 | Удаление записи словаря | `DELETE /api/dictionaries` | 200, `ok=true` | Пройдено |
| API‑DICT‑05 | Повторное удаление | `DELETE /api/dictionaries` | 404, запись не найдена | Пройдено |
| API‑CAT‑01 | Получение списка сотрудников | `GET /api/catalog/:branchCode` | 200, есть `table1RowIds` | Пройдено |
| API‑CAT‑02 | Осмотры/история сотрудника | `GET /api/catalog/:branchCode/patient/:patientId` | 200, есть `table2RowIds` | Пройдено |
| API‑HIST‑01 | Добавление строки истории | `POST /api/catalog/:branchCode/history` | 201, возвращается `id` | Пройдено |
| API‑HIST‑02 | Редактирование строки истории | `PUT /api/catalog/:branchCode/history/:id` | 200, данные обновлены | Пройдено |
| API‑HIST‑03 | Удаление строки истории | `DELETE /api/catalog/:branchCode/history/:id` | 200, `ok=true` | Пройдено |
| API‑HIST‑04 | Повторное удаление истории | `DELETE /api/catalog/:branchCode/history/:id` | 404, строка не найдена | Пройдено |

## 4 Артефакты для защиты
Рекомендуемые подтверждения (скриншоты из Postman):
- Добавление словаря: `201 Created`.
- Дубликат словаря: `409 Conflict`.
- Повторное удаление: `404 Not Found`.
- CRUD истории: `201` → `200` → `200` → `404`.

