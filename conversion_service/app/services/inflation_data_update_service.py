"""Сервис автоматического обновления оценок трендовой и базовой инфляции ЦБ РФ.

Задача запускается планировщиком два раза в месяц. Ссылка на актуальный
Excel-файл ищется по названию пункта на странице ЦБ, после чего файл
скачивается и передаётся в существующий пайплайн парсинга и записи в БД.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import date
from typing import Any, Callable, Dict, Optional

from conversion_service.app.services.inflation_service import get_inflation_service
from conversion_service.app.utils.cbr_inflation_data_links_parser import (
    InflationDataFileLink,
    resolve_inflation_data_link,
)
from conversion_service.config.settings import settings

logger = logging.getLogger(__name__)

LinkResolver = Callable[[str, int], Optional[InflationDataFileLink]]


class InflationDataUpdateService:
    """Обновляет оценки трендовой и базовой инфляции по ссылке со страницы ЦБ."""

    def __init__(
        self,
        inflation_service: Any | None = None,
        link_resolver: LinkResolver | None = None,
    ) -> None:
        self._inflation_service = inflation_service or get_inflation_service()
        self._link_resolver = link_resolver or resolve_inflation_data_link

    async def run(self, today: date | None = None) -> Dict[str, Any]:
        """Выполнить одну попытку обновления.

        Returns:
            Словарь со статусом ``completed`` или ``not_completed``.
        """
        current = today or date.today()
        checked_at = current.isoformat()

        page_url = settings.INFLATION_DATA_PAGE_URL
        timeout = settings.INFLATION_DATA_HTTP_TIMEOUT_SECONDS
        link = await asyncio.to_thread(self._link_resolver, page_url, timeout)

        if link is None:
            logger.warning(
                "[INFLATION DATA UPDATE] На странице не найдена ссылка на файл"
            )
            return {
                "status": "not_completed",
                "reason": "link_not_found",
                "checked_at": checked_at,
            }

        logger.info(
            "[INFLATION DATA UPDATE] Загрузка файла: %s (%s)",
            link.url,
            link.title,
        )
        await self._inflation_service.download_and_parse_est_infl(url=link.url)

        logger.info("[INFLATION DATA UPDATE] Обновление завершено")
        return {
            "status": "completed",
            "action": "updated",
            "url": link.url,
            "title": link.title,
            "checked_at": checked_at,
        }


_inflation_data_update_service: Optional[InflationDataUpdateService] = None


def get_inflation_data_update_service() -> InflationDataUpdateService:
    """Возвращает синглтон-экземпляр сервиса обновления."""
    global _inflation_data_update_service
    if _inflation_data_update_service is None:
        _inflation_data_update_service = InflationDataUpdateService()
    return _inflation_data_update_service
