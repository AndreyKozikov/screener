"""Загрузка и разбор еженедельных PDF-отчётов Росстата."""

import logging
import re
import warnings
from collections.abc import Collection
from io import BytesIO

import requests
from pypdf import PdfReader

from .rosstat_ipc_links_parser import COMPENDIUM_URL, extract_period, fetch_weekly_publications

logger = logging.getLogger(__name__)

_HEADING = re.compile(
    r"об оценке индекса потребительских цен\s+(со?\s+.{1,90}?\s+\d{4}\s+года?)",
    re.IGNORECASE,
)
_PROSE_VALUE = re.compile(
    r"за период со?\s+[^%]{1,85}?\s+индекс потребительских цен\s*\d*\s*,?\s*"
    r"(?:по оценке Росстата,?\s*)?составил\s+(\d+(?:[,.]\d+)?)\s*%",
    re.IGNORECASE,
)
_TABLE_VALUE = re.compile(
    r"индекс потребительских цен\s*\(оценка\)\s+(\d+(?:[,.]\d+)?)(?=\s|$)",
    re.IGNORECASE,
)


def parse_report(pdf: bytes, source_url: str = "") -> dict:
    """Извлекает период и недельный индекс из первой страницы отчёта."""
    if not pdf.startswith(b"%PDF-"):
        raise ValueError("Полученный файл не содержит заголовка PDF")
    try:
        raw_text = PdfReader(BytesIO(pdf)).pages[0].extract_text()
    except Exception as exc:
        # Повреждения внутренних объектов PDF вызывают разные исключения в декодерах pypdf.
        raise ValueError("Не удалось прочитать первую страницу PDF") from exc
    text = " ".join(raw_text.replace("\u00ad", "").replace("\u200b", "").split())
    heading = _HEADING.search(text)
    if not heading:
        raise ValueError("В PDF не найден заголовок недельного отчёта")
    start, end = extract_period(heading[1])
    summary = re.split("продовольственные товары", text[heading.end():], maxsplit=1, flags=re.I)[0]
    value = _PROSE_VALUE.search(summary)
    if not value:
        table = re.search(r"к предыдущей дате регистрации\s+с начала\b", summary, re.I)
        if table:
            value = _TABLE_VALUE.search(summary, table.end())
    if not value:
        raise ValueError("Не найден недельный ИПЦ в тексте или сводной таблице")
    return {"source_url": source_url, "start_date": start, "end_date": end,
            "ipc_weekly": float(value[1].replace(",", "."))}


def download_reports(compendium_url: str, verify_ssl: bool = False, timeout: int = 30,
                     *, known_start_dates: Collection[str] = ()) -> list[dict]:
    publications = fetch_weekly_publications(compendium_url, verify_ssl=verify_ssl, timeout=timeout)
    known = set(known_start_dates)
    reports = []
    for item in publications:
        if item.start_date in known:
            continue
        try:
            with warnings.catch_warnings():
                if not verify_ssl:
                    warnings.simplefilter("ignore")
                response = requests.get(item.url, headers={"User-Agent": "Mozilla/5.0"},
                                        verify=verify_ssl, timeout=timeout)
            response.raise_for_status()
            report = parse_report(response.content, item.url)
            if (report["start_date"], report["end_date"]) != (item.start_date, item.end_date):
                raise ValueError("Период в PDF отличается от периода в заголовке карточки")
        except (requests.RequestException, ValueError):
            logger.exception("[ROSSTAT REPORT] Ошибка обработки отчёта %s (%s — %s)",
                             item.url, item.start_date, item.end_date)
            continue
        reports.append(report)
        known.add(item.start_date)
    if not reports and any(item.start_date not in known for item in publications):
        raise RuntimeError("Не удалось обработать ни одного нового недельного отчёта Росстата")
    return reports


def get_ipc_weekly(*, known_start_dates: Collection[str] = ()) -> list[dict]:
    return download_reports(COMPENDIUM_URL, timeout=60, known_start_dates=known_start_dates)
