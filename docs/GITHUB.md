# Как выложить проект (и документацию) на GitHub

Документация к системе — в Markdown (`docs/`, `ДОКУМЕНТАЦИЯ_Медосмотры_ЕДИНЫЙ_ФАЙЛ.md` и др.). **Не используйте** в корне проекта команду `git add .`, если в папке лежат пояснительная записка и другие материалы ВКР: тогда в Git попадёт лишнее. Вместо этого после `git init` выполните:

```powershell
cd "$env:USERPROFILE\OneDrive\Документы\Diplom"
python scripts/stage_website_repo.py
```

Скрипт добавляет в индекс только код (`backend/`, `frontend/`, `sql/`) и согласованную документацию. Остальное отсекается и правилами в `.gitignore`.

### Автор коммитов (обязательно перед первым `git commit`)

Чтобы в истории Git отображались **вы**, а не чужой или временный автор с этого компьютера, в папке проекта выполните (подставьте свои данные):

```powershell
git config user.name "Иван Иванов"
git config user.email "you@example.com"
```

Для одного репозитория достаточно без `--global`. Почту можно взять с GitHub: **Settings → Emails** (в т.ч. вид `id+username@users.noreply.github.com`).

## 1. Установите Git и войдите в GitHub

- [Git for Windows](https://git-scm.com/download/win)  
- Аккаунт на [github.com](https://github.com)

Один раз настройте имя и почту (подставьте свои):

```powershell
git config --global user.name "Ваше Имя"
git config --global user.email "you@example.com"
```

## 2. Создайте пустой репозиторий на сайте GitHub

1. Войдите на GitHub → **New repository**.  
2. Имя, например: `medosmotry` или `diplom-medosmotry`.  
3. Можно сделать **Private**, если не хотите открытый доступ к коду.  
4. **Не** ставьте галочки «Add README / .gitignore» — они уже есть локально.  
5. Нажмите **Create repository**.

Скопируйте URL вида `https://github.com/ВАШ_ЛОГИН/medosmotry.git`.

## 3. Первый push из папки проекта

В PowerShell (путь к проекту замените на свой, если отличается).

**Если Git в этой папке уже настроен** (есть папка `.git` и коммиты), достаточно:

```powershell
cd "$env:USERPROFILE\OneDrive\Документы\Diplom"

git branch -M main
git remote add origin https://github.com/ВАШ_ЛОГИН/ИМЯ_РЕПО.git
git push -u origin main
```

**Если репозиторий создаёте с нуля** (пустая история, только сайт и доки):

```powershell
cd "$env:USERPROFILE\OneDrive\Документы\Diplom"

git init
git branch -M main
python scripts/stage_website_repo.py

git config user.name "Ваше Имя"
git config user.email "you@example.com"
git commit -m "Initial commit: веб-приложение Медосмотры и документация"

git remote add origin https://github.com/ВАШ_ЛОГИН/ИМЯ_РЕПО.git
git push -u origin main
```

При первом `git push` GitHub попросит авторизацию: удобнее **Personal Access Token** (Settings → Developer settings) или **GitHub CLI** (`gh auth login`).

Если `git remote add origin` выдаёт ошибку «remote origin already exists», замените URL так:

```powershell
git remote set-url origin https://github.com/ВАШ_ЛОГИН/ИМЯ_РЕПО.git
```

## 4. Объём репозитория

В открытом репозитории на GitHub хранится **прототип приложения и эксплуатационная документация** (см. `python scripts/stage_website_repo.py`). Пояснительная записка, отчёты по практике и прочие файлы диплома остаются у вас локально в папке `Diplom`, но в Git по умолчанию не попадают.

## 5. Что не попадёт в GitHub

В `.gitignore` указаны `node_modules/`, `.env`, крупные видео/аудио (`*.mp4`, `*.wav`), временные файлы Office (`~$*`), а также типичные материалы ВКР в корне папки (`/ПЗ_*`, `/ПОЯСНИТЕЛЬНАЯ_*`, …). После `git clone` на другом ПК нужно снова выполнить `npm install` в `backend/` и создать свой `backend/.env`.
