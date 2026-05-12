# -*- coding: utf-8 -*-
"""Сборка единого DOCX из документации «Медосмотры» (Markdown → Word)."""
from __future__ import annotations

import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.text import WD_LINE_SPACING
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from docx.text.paragraph import Paragraph

BLACK = RGBColor(0, 0, 0)
BODY_FONT_PT = 14.0  # типичный кегль пояснительной записки по ГОСТ
HEADING_SIZES = {1: Pt(16), 2: Pt(14), 3: Pt(14)}

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "ДОКУМЕНТАЦИЯ_Медосмотры_ПОЛНЫЙ_КОМПЛЕКТ.docx"
# Дублирующее имя латиницей — удобно, если проводник искажает кириллицу в архивах
OUT_LATIN = ROOT / "DOCUMENTATION_Medosmotry_FULL.docx"

FILES = [
    (ROOT / "ДОКУМЕНТАЦИЯ_Медосмотры_ЕДИНЫЙ_ФАЙЛ.md", None),
    (ROOT / "ЗАПУСК_ПОСЛЕ_ИЗМЕНЕНИЙ.md", "Приложение А. Запуск после изменений (шпаргалка)"),
    (ROOT / "sql" / "README_pgadmin.md", "Приложение Б. Создание базы medosmotr в pgAdmin 4"),
    (ROOT / "ТЕСТ_ОТЧЕТ_POSTMAN.md", "Приложение В. Тест-отчёт по API (исходный файл)"),
    (ROOT / "docs" / "README.md", "Приложение Г. Оглавление комплекта (папка docs)"),
    (ROOT / "docs" / "РУКОВОДСТВО_ПОЛЬЗОВАТЕЛЯ_Медосмотры.md", "Приложение Д. Руководство пользователя (исходный файл)"),
    (ROOT / "docs" / "РУКОВОДСТВО_АДМИНИСТРАТОРА_И_ПРОГРАММИСТА_Медосмотры.md", "Приложение Е. Руководство администратора (исходный файл)"),
]


def set_run_font_cyrillic(run, name: str = "Times New Roman", size_pt: float = BODY_FONT_PT):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size_pt)
    run.font.color.rgb = BLACK


def _clear_shading_from_p_pr(p_element):
    pPr = p_element.find(qn("w:pPr"))
    if pPr is None:
        return
    for shd in list(pPr.findall(qn("w:shd"))):
        pPr.remove(shd)


def _clear_shading_from_tc_pr(tc):
    tcPr = tc.find(qn("w:tcPr"))
    if tcPr is None:
        return
    for shd in list(tcPr.findall(qn("w:shd"))):
        tcPr.remove(shd)


def _clear_run_highlight(run):
    run.font.color.rgb = BLACK
    rPr = run._element.get_or_add_rPr()
    for hi in list(rPr.findall(qn("w:highlight"))):
        rPr.remove(hi)


def _paragraph_heading_level(p: Paragraph) -> int | None:
    name = (p.style and p.style.name) or ""
    if name.startswith("Heading"):
        tail = name.replace("Heading", "").strip()
        if tail.isdigit():
            lvl = int(tail)
            return lvl if 1 <= lvl <= 3 else None
    if name.startswith("Заголовок"):
        tail = name.replace("Заголовок", "").strip()
        if tail.isdigit():
            lvl = int(tail)
            return lvl if 1 <= lvl <= 3 else None
    return None


def _is_code_paragraph(p: Paragraph) -> bool:
    for r in p.runs:
        if r.font.name and "Consolas" in r.font.name:
            return True
    return False


def apply_gost_formatting(doc: Document) -> None:
    """ГОСТ-подобное оформление: чёрный текст, без заливок, без интервалов до/после, абзац 1,25 см, интервал одинарный."""
    # Базовый стиль Normal
    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    normal.font.size = Pt(BODY_FONT_PT)
    normal.font.color.rgb = BLACK

    for lvl in (1, 2, 3):
        try:
            hs = doc.styles[f"Heading {lvl}"]
            hs.font.name = "Times New Roman"
            hs._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
            hs.font.bold = True
            hs.font.color.rgb = BLACK
            hs.font.size = HEADING_SIZES[lvl]
            hpf = hs.paragraph_format
            hpf.space_before = Pt(0)
            hpf.space_after = Pt(0)
            hpf.line_spacing_rule = WD_LINE_SPACING.SINGLE
            hpf.first_line_indent = Cm(0)
            hpf.left_indent = Pt(0)
        except KeyError:
            pass

    for p in doc.paragraphs:
        _clear_shading_from_p_pr(p._element)
        hl = _paragraph_heading_level(p)
        if hl is not None:
            pf = p.paragraph_format
            pf.space_before = Pt(0)
            pf.space_after = Pt(0)
            pf.line_spacing_rule = WD_LINE_SPACING.SINGLE
            pf.first_line_indent = Cm(0)
            pf.left_indent = Pt(0)
            pf.keep_with_next = False
            for r in p.runs:
                _clear_run_highlight(r)
                r.font.name = "Times New Roman"
                r._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
                r.font.size = HEADING_SIZES[hl]
                r.bold = True
            continue

        if _is_code_paragraph(p):
            pf = p.paragraph_format
            pf.space_before = Pt(0)
            pf.space_after = Pt(0)
            pf.line_spacing_rule = WD_LINE_SPACING.SINGLE
            pf.first_line_indent = Cm(0)
            pf.left_indent = Cm(1.25)
            for r in p.runs:
                _clear_run_highlight(r)
                if r.font.name and "Consolas" in r.font.name:
                    r.font.color.rgb = BLACK
            continue

        # Обычный текст, списки
        pf = p.paragraph_format
        pf.space_before = Pt(0)
        pf.space_after = Pt(0)
        pf.line_spacing_rule = WD_LINE_SPACING.SINGLE
        pf.first_line_indent = Cm(1.25)
        pf.left_indent = Pt(0)
        for r in p.runs:
            _clear_run_highlight(r)
            if not r.font.size:
                set_run_font_cyrillic(r, size_pt=BODY_FONT_PT)

    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                _clear_shading_from_tc_pr(cell._tc)
                for p in cell.paragraphs:
                    _clear_shading_from_p_pr(p._element)
                    pf = p.paragraph_format
                    pf.space_before = Pt(0)
                    pf.space_after = Pt(0)
                    pf.line_spacing_rule = WD_LINE_SPACING.SINGLE
                    pf.first_line_indent = Cm(0)
                    pf.left_indent = Pt(0)
                    for r in p.runs:
                        _clear_run_highlight(r)
                        set_run_font_cyrillic(r, size_pt=10.5)


def add_paragraph_bold(doc: Document, text: str, style: str | None = None) -> Paragraph:
    try:
        p = doc.add_paragraph(style=style) if style else doc.add_paragraph()
    except (KeyError, ValueError):
        p = doc.add_paragraph()
        if style and "Bullet" in style:
            text = "• " + text
        elif style and "Number" in style:
            text = "— " + text
    parts = re.split(r"(\*\*.+?\*\*|`[^`]+`)", text)
    for part in parts:
        if not part:
            continue
        if part.startswith("**") and part.endswith("**") and len(part) > 4:
            run = p.add_run(part[2:-2])
            run.bold = True
            set_run_font_cyrillic(run)
        elif part.startswith("`") and part.endswith("`"):
            run = p.add_run(part[1:-1])
            run.font.name = "Consolas"
            run._element.rPr.rFonts.set(qn("w:eastAsia"), "Consolas")
            run.font.size = Pt(11)
            run.font.color.rgb = BLACK
        else:
            run = p.add_run(part)
            set_run_font_cyrillic(run)
    return p


def add_markdown_table(doc: Document, rows: list[list[str]]):
    if not rows:
        return
    ncols = max(len(r) for r in rows)
    table = doc.add_table(rows=len(rows), cols=ncols)
    table.style = "Table Grid"
    for i, row in enumerate(rows):
        for j in range(ncols):
            cell = row[j] if j < len(row) else ""
            table.rows[i].cells[j].text = cell
            for p in table.rows[i].cells[j].paragraphs:
                for run in p.runs:
                    set_run_font_cyrillic(run, size_pt=10.5)


def is_table_row(line: str) -> bool:
    s = line.strip()
    return s.startswith("|") and s.count("|") >= 2


def is_table_sep(line: str) -> bool:
    s = line.strip().replace(" ", "")
    return re.match(r"^\|?[-:|]+\|?$", s) is not None


def process_markdown_block(doc: Document, lines: list[str], start: int) -> int:
    """Обработать lines с индекса start до конца блока; вернуть следующий индекс."""
    i = start
    in_code = False
    code_lines: list[str] = []

    while i < len(lines):
        line = lines[i]
        raw = line.rstrip("\n")

        if raw.strip().startswith("```"):
            if in_code:
                p = doc.add_paragraph()
                run = p.add_run("\n".join(code_lines))
                run.font.name = "Consolas"
                run._element.rPr.rFonts.set(qn("w:eastAsia"), "Consolas")
                run.font.size = Pt(10)
                code_lines = []
                in_code = False
            else:
                in_code = True
            i += 1
            continue

        if in_code:
            code_lines.append(raw)
            i += 1
            continue

        if raw.strip() == "---":
            i += 1
            continue

        if is_table_row(raw) and not is_table_sep(raw):
            table_rows: list[list[str]] = []
            while i < len(lines) and is_table_row(lines[i]):
                row_line = lines[i].strip()
                if is_table_sep(row_line):
                    i += 1
                    continue
                cells = [c.strip() for c in row_line.strip("|").split("|")]
                table_rows.append(cells)
                i += 1
            add_markdown_table(doc, table_rows)
            continue

        m = re.match(r"^(#{1,4})\s+(.*)$", raw)
        if m:
            level = min(len(m.group(1)), 3)
            text = m.group(2).strip()
            doc.add_heading(text, level=level)
            i += 1
            continue

        m = re.match(r"^(\d+)\.\s+(.*)$", raw.strip())
        if m:
            add_paragraph_bold(doc, m.group(2), style="List Number")
            i += 1
            continue

        if raw.strip().startswith("- ") or raw.strip().startswith("* "):
            body = re.sub(r"^[-*]\s+", "", raw.strip())
            add_paragraph_bold(doc, body, style="List Bullet")
            i += 1
            continue

        if not raw.strip():
            i += 1
            continue

        add_paragraph_bold(doc, raw.strip())
        i += 1

    return i


def append_file(doc: Document, path: Path, appendix_title: str | None):
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines(keepends=True)
    if appendix_title:
        doc.add_page_break()
        doc.add_heading(appendix_title, level=1)
    process_markdown_block(doc, lines, 0)


def main():
    try:
        from docx import Document as _  # noqa: F401
    except ImportError:
        print("Установите: python -m pip install python-docx", file=sys.stderr)
        sys.exit(1)

    doc = Document()

    doc.core_properties.title = "Документация «Медосмотры»"
    doc.core_properties.subject = "ВКР, пользовательская и техническая документация"

    first = True
    for path, appendix in FILES:
        if not path.exists():
            print("Пропуск (нет файла):", path, file=sys.stderr)
            continue
        if not first:
            pass  # appendix titles add page_break
        first = False
        append_file(doc, path, appendix)

    apply_gost_formatting(doc)

    doc.save(OUT)
    try:
        doc.save(OUT_LATIN)
    except PermissionError:
        print("Предупреждение: не удалось обновить", OUT_LATIN, "(закройте файл в Word и запустите скрипт снова).", file=sys.stderr)
    print("OK:", OUT)
    if OUT_LATIN.exists():
        print("OK:", OUT_LATIN)


if __name__ == "__main__":
    main()
