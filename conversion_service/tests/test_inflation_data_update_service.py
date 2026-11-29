"""Тесты сервиса автоматического обновления данных по инфляции."""

import unittest
from datetime import date
from unittest.mock import AsyncMock, Mock

from conversion_service.app.services.inflation_data_update_service import (
    InflationDataUpdateService,
)
from conversion_service.app.utils.cbr_inflation_data_links_parser import (
    InflationDataFileLink,
)
from conversion_service.config.settings import settings


class InflationDataUpdateServiceTests(unittest.IsolatedAsyncioTestCase):
    async def test_passes_resolved_url_to_existing_pipeline(self) -> None:
        link = InflationDataFileLink(
            url="https://cbr.ru/Content/Document/File/108633/est_infl.xlsx",
            title=(
                "Оценки трендовой инфляции и модифицированных показателей "
                "базовой инфляции"
            ),
        )
        inflation_service = Mock()
        inflation_service.download_and_parse_est_infl = AsyncMock(return_value=None)
        resolver = Mock(return_value=link)
        service = InflationDataUpdateService(
            inflation_service=inflation_service,
            link_resolver=resolver,
        )

        result = await service.run(today=date(2026, 11, 1))

        resolver.assert_called_once_with(
            settings.INFLATION_DATA_PAGE_URL,
            settings.INFLATION_DATA_HTTP_TIMEOUT_SECONDS,
        )
        inflation_service.download_and_parse_est_infl.assert_awaited_once_with(
            url=link.url,
        )
        self.assertEqual(
            result,
            {
                "status": "completed",
                "action": "updated",
                "url": link.url,
                "title": link.title,
                "checked_at": "2026-11-01",
            },
        )

    async def test_reports_not_completed_when_link_is_missing(self) -> None:
        inflation_service = Mock()
        inflation_service.download_and_parse_est_infl = AsyncMock()
        service = InflationDataUpdateService(
            inflation_service=inflation_service,
            link_resolver=Mock(return_value=None),
        )

        result = await service.run(today=date(2026, 11, 15))

        self.assertEqual(
            result,
            {
                "status": "not_completed",
                "reason": "link_not_found",
                "checked_at": "2026-11-15",
            },
        )
        inflation_service.download_and_parse_est_infl.assert_not_awaited()


if __name__ == "__main__":
    unittest.main()
