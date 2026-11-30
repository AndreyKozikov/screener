"""Чтение карточек еженедельного ИПЦ из каталога Росстата."""

import logging
import re
import warnings
from dataclasses import dataclass
from datetime import date
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

import requests

logger = logging.getLogger(__name__)
COMPENDIUM_URL = "https://www.rosstat.gov.ru/compendium/document/50798"
_WEEKLY_TITLE = "об оценке индекса потребительских цен"
_PERIOD = re.compile(
    r"\bсо?\s+(\d{1,2})\s+(?:([а-яё]+)\s+)?по\s+(\d{1,2})\s+"
    r"([а-яё]+)\s+(\d{4})\s+год", re.IGNORECASE,
)
_MONTHS = {
    name: number for number, name in enumerate(
        "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(), 1
    )
}


def extract_period(title: str) -> tuple[str, str]:
    """Возвращает даты отчётного периода в формате БД."""
    match = _PERIOD.search(title.casefold())
    if not match:
        raise ValueError(f"Не найден отчётный период: {title}")
    first_day, first_month, last_day, last_month, year = match.groups()
    try:
        start_month = _MONTHS[first_month or last_month]
        end_month = _MONTHS[last_month]
    except KeyError as exc:
        raise ValueError(f"Неизвестный месяц в периоде: {title}") from exc
    start = date(int(year) - (start_month > end_month), start_month, int(first_day))
    end = date(int(year), end_month, int(last_day))
    if start > end:
        raise ValueError(f"Начало периода позже окончания: {title}")
    return start.isoformat(), end.isoformat()


@dataclass(frozen=True)
class WeeklyPublication:
    url: str
    start_date: str
    end_date: str


class _PublicationParser(HTMLParser):
    """Связывает заголовок и PDF внутри одной карточки независимо от порядка элементов."""

    def __init__(self, base_url: str):
        super().__init__()
        self.base_url = base_url
        self.publications: list[WeeklyPublication] = []
        self.depth = 0
        self.title_depth = 0
        self.title_parts: list[str] = []
        self.pdf_url = ""

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        classes = (attributes.get("class") or "").split()
        if tag == "div":
            if "document-list__item" in classes:
                self.depth = 1
                self.title_depth = 0
                self.title_parts.clear()
                self.pdf_url = ""
            elif self.depth:
                self.depth += 1
                if "document-list__item-title" in classes:
                    self.title_depth = self.depth
        elif self.depth and tag == "a":
            href = attributes.get("href") or ""
            url = urljoin(self.base_url, href)
            parsed = urlsplit(url)
            if (parsed.hostname in {"rosstat.gov.ru", "www.rosstat.gov.ru"}
                    and parsed.scheme in {"http", "https"}
                    and parsed.path.startswith("/storage/mediabank/")
                    and parsed.path.lower().endswith(".pdf")):
                self.pdf_url = url

    def handle_data(self, data):
        if self.title_depth:
            self.title_parts.append(data)

    def handle_endtag(self, tag):
        if tag != "div" or not self.depth:
            return
        if self.depth == self.title_depth:
            self.title_depth = 0
        self.depth -= 1
        if self.depth or not self.pdf_url:
            return
        title = " ".join("".join(self.title_parts).split())
        if title.casefold().startswith(_WEEKLY_TITLE):
            try:
                start, end = extract_period(title)
            except ValueError as exc:
                logger.warning("[ROSSTAT PARSER] Пропущена карточка %s: %s", self.pdf_url, exc)
                return
            self.publications.append(WeeklyPublication(self.pdf_url, start, end))


def fetch_weekly_publications(url: str, *, verify_ssl: bool, timeout: int) -> list[WeeklyPublication]:
    with warnings.catch_warnings():
        if not verify_ssl:
            warnings.simplefilter("ignore")
        response = requests.get(url, headers={"User-Agent": "Mozilla/5.0"},
                                verify=verify_ssl, timeout=timeout)
    response.raise_for_status()
    parser = _PublicationParser(response.url)
    parser.feed(response.content.decode("utf-8-sig"))
    parser.close()
    if not parser.publications:
        raise ValueError("В каталоге Росстата не найдены карточки недельного ИПЦ с PDF")
    return list(dict.fromkeys(parser.publications))


def fetch_weekly_ipc_links(url: str = COMPENDIUM_URL, *, verify_ssl: bool = False,
                           timeout: int = 30) -> list[str]:
    """Возвращает абсолютные ссылки на недельные отчёты в порядке каталога."""
    return [item.url for item in fetch_weekly_publications(url, verify_ssl=verify_ssl, timeout=timeout)]
