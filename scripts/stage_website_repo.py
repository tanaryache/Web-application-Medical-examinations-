# -*- coding: utf-8 -*-
"""Stage only web app + project documentation (run from repo root: python scripts/stage_website_repo.py)."""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def run_git(*args: str) -> None:
    subprocess.check_call(["git", "-C", str(ROOT), *args])


def add_if_exists(rel: str) -> None:
    p = ROOT / rel
    if p.exists():
        run_git("add", "--", rel)
        print("  +", rel)
    else:
        print("  (skip missing)", rel)


def main() -> int:
    if not (ROOT / ".git").is_dir():
        print("Run from project root after: git init", file=sys.stderr)
        return 1

    print("Staging website + documentation only...")
    run_git("add", "--", ".gitignore", "README.md")
    run_git("add", "--", "backend/", "frontend/", "sql/", "docs/", "start-tunnel.ps1")

    for rel in (
        "ДОКУМЕНТАЦИЯ_Медосмотры_ЕДИНЫЙ_ФАЙЛ.md",
        "ДОКУМЕНТАЦИЯ_Медосмотры_ПОЛНЫЙ_КОМПЛЕКТ.docx",
        "DOCUMENTATION_Medosmotry_FULL.docx",
        "ЗАПУСК_ПОСЛЕ_ИЗМЕНЕНИЙ.md",
        "ТЕСТ_ОТЧЕТ_POSTMAN.md",
        "ТЗ_Медосмотры.md",
        "РАЗВЁРТЫВАНИЕ_И_ПЕРЕДАЧА_ЗАКАЗЧИКУ.md",
        "ЭТАПЫ_ОБНОВЛЕНИЯ_БД_И_ПРОВЕРКИ_ГЛАВНОЙ.md",
        "ИНСТРУКЦИЯ_ПО_ШАГАМ.md",
        "ПОЛНАЯ_ДОКУМЕНТАЦИЯ_САЙТА.md",
        "ЧТО_КАК_РАБОТАЕТ.md",
    ):
        add_if_exists(rel)

    run_git("add", "--", "scripts/stage_website_repo.py")
    run_git("add", "--", "scripts/stage_website_repo.ps1")
    run_git("add", "--", "scripts/build_documentation_docx.py")

    print("\nDone. Check: git status")
    print("Set commit author (your name), then commit:")
    print('  git config user.name "Your Name"')
    print('  git config user.email "you@example.com"')
    print('  git commit -m "Initial commit: Medosmotry web app and documentation"')
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
