"""Резолвер ссылки на Excel-файл оценок трендовой инфляции Банка России.

Страница: https://cbr.ru/statistics/ddkp/aipd/
Пункт: «Оценки трендовой инфляции и модифицированных показателей базовой
инфляции». Имя файла может меняться, поэтому ссылка ищется по названию
пункта, а не по имени файла.
"""

from __future__ import annotations

import html as html_lib
import logging
import re
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urljoin

import requests

logger = logging.getLogger(__name__)

CBR_BASE_URL = "https://cbr.ru"
DEFAULT_PAGE_URL = "https://cbr.ru/statistics/ddkp/aipd/"
DEFAULT_TIMEOUT_SECONDS = 30

TARGET_TITLE = (
    "Оценки трендовой инфляции и модифицированных показателей базовой инфляции"
)
# Ключевые фрагменты названия пункта: нужны, если заголовок немного изменился.
_TARGET_MARKERS = ("трендовой инфляции", "базовой инфляции")

_DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
}

# Начало карточки документа на странице ЦБ.
_DOCUMENT_BLOCK_PATTERN = re.compile(
    r'<div\b[^>]*\bclass="[^"]*\bdocument-regular\b[^"]*"[^>]*>',
    re.IGNORECASE,
)
# Ссылки внутри карточки документа.
_ANCHOR_PATTERN = re.compile(
    r'<a\b[^>]*\bhref="([^"]+)"[^>]*>(.*?)</a>',
    re.IGNORECASE | re.DOTALL,
)
_TAG_PATTERN = re.compile(r"<[^>]+>")


@dataclass(frozen=True)
class InflationDataFileLink:
    """Ссылка на Excel-файл оценок трендовой и базовой инфляции."""

    url: str
    title: str


def _clean_text(value: str) -> str:
    """Убрать HTML-теги, сущности и лишние пробелы, сохранив регистр."""
    text = _TAG_PATTERN.sub(" ", value or "")
    text = html_lib.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def _normalize_text(value: str) -> str:
    """Привести текст к нижнему регистру и убрать пунктуацию для сравнения."""
    text = _clean_text(value).lower()
    text = re.sub(r"[\W_]+", " ", text, flags=re.UNICODE)
    return re.sub(r"\s+", " ", text).strip()


def _is_target_title(title: str) -> bool:
    """Проверить, что заголовок пункта соответствует искомому."""
    normalized = _normalize_text(title)
    if not normalized:
        return False
    if _normalize_text(TARGET_TITLE) in normalized:
        return True
    return all(marker in normalized for marker in _TARGET_MARKERS)


def _is_excel_href(href: str) -> bool:
    """Проверить, что ссылка ведёт на Excel-файл, не опираясь на его имя."""
    clean = href.split("?", 1)[0].split("#", 1)[0].lower()
    return clean.endswith((".xlsx", ".xls"))


def extract_inflation_data_link(
    html: str,
    page_url: str = DEFAULT_PAGE_URL,
) -> Optional[InflationDataFileLink]:
    """Извлечь ссылку на Excel-файл по названию пункта страницы ЦБ."""
    blocks = list(_DOCUMENT_BLOCK_PATTERN.finditer(html))
    for index, match in enumerate(blocks):
        start = match.start()
        end = blocks[index + 1].start() if index + 1 < len(blocks) else len(html)
        block = html[start:end]

        for href, anchor_body in _ANCHOR_PATTERN.findall(block):
            title = _clean_text(anchor_body)
            if not _is_target_title(title):
                continue
            if not _is_excel_href(href):
                logger.warning(
                    "[CBR INFLATION DATA] Найден пункт без Excel-файла: %s",
                    href,
                )
                continue
            url = urljoin(page_url, html_lib.unescape(href))
            logger.info(
                "[CBR INFLATION DATA] Найдена ссылка на файл: %s (%s)",
                url,
                title,
            )
            return InflationDataFileLink(url=url, title=title)

    return None


def fetch_inflation_data_link(
    page_url: str = DEFAULT_PAGE_URL,
    timeout: int = DEFAULT_TIMEOUT_SECONDS,
) -> Optional[InflationDataFileLink]:
    """Загрузить страницу ЦБ и вернуть ссылку на Excel-файл."""
    logger.info("[CBR INFLATION DATA] Загрузка страницы: %s", page_url)
    response = requests.get(page_url, headers=_DEFAULT_HEADERS, timeout=timeout)
    response.raise_for_status()
    link = extract_inflation_data_link(response.text, page_url)
    if link is None:
        logger.warning(
            "[CBR INFLATION DATA] На странице не найден пункт «%s»",
            TARGET_TITLE,
        )
    return link


def resolve_inflation_data_link(
    page_url: str = DEFAULT_PAGE_URL,
    timeout: int = DEFAULT_TIMEOUT_SECONDS,
) -> Optional[InflationDataFileLink]:
    """Загрузить страницу и вернуть ссылку на актуальный Excel-файл."""
    return fetch_inflation_data_link(page_url, timeout)
