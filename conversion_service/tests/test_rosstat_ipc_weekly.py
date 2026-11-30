"""Проверки отбора и загрузки недельных выпусков Росстата."""

import unittest
from unittest.mock import Mock, patch

import requests

from conversion_service.app.services import ipc_service
from conversion_service.app.utils import rosstat_ipc_reports_parser as reports
from conversion_service.app.utils.rosstat_ipc_links_parser import (
    COMPENDIUM_URL, WeeklyPublication, fetch_weekly_publications,
)


class WeeklyReportTests(unittest.TestCase):
    def test_cards_use_title_period_and_only_weekly_pdf(self):
        html = """
        <div class="document-list__item">
          <a href="/storage/mediabank/177_25-11-2026.pdf">PDF</a>
          <div class="document-list__item-title">Об оценке индекса потребительских цен
          с 27 октября по 2 ноября 2026 года</div>
          <a href="/storage/mediabank/177_25-11-2026.html">HTML</a>
        </div>
        <div class="document-list__item">
          <div class="document-list__item-title">О потребительских ценах на нефтепродукты</div>
          <a href="/storage/mediabank/178_25-11-2026.pdf">PDF</a>
        </div>"""
        with patch.object(requests, "get", return_value=Mock(url=COMPENDIUM_URL, content=html.encode())):
            result = fetch_weekly_publications(COMPENDIUM_URL, verify_ssl=True, timeout=5)
        self.assertEqual(result, [WeeklyPublication(
            "https://www.rosstat.gov.ru/storage/mediabank/177_25-11-2026.pdf",
            "2026-10-27", "2026-11-02",
        )])

    def test_download_continues_after_bad_files_and_skips_known_periods(self):
        known = WeeklyPublication("known", "2026-11-10", "2026-11-16")
        urls = ["offline", "damaged", "wrong-period", "valid", "duplicate"]
        new = [WeeklyPublication(url, "2026-11-17", "2026-11-23") for url in urls]
        title = "Об оценке индекса потребительских цен с 17 по 23 ноября 2026 года"
        prose = "За период с 17 по 23 ноября 2026 г. индекс потребительских цен2, по оценке Росстата, составил 100,30%, с начала месяца – 100,60%."
        pages = [Mock(extract_text=Mock(return_value=t + " " + prose))
                 for t in [title.replace("17 по 23", "10 по 16"), title]]
        responses = [requests.Timeout(), Mock(content=b"damaged"),
                     Mock(content=b"%PDF-wrong"), Mock(content=b"%PDF-valid")]
        with (patch.object(reports, "fetch_weekly_publications", return_value=[known, *new]),
              patch.object(requests, "get", side_effect=responses) as get,
              patch.object(reports, "PdfReader", side_effect=[Mock(pages=[page]) for page in pages]),
              self.assertLogs(reports.logger, level="ERROR") as logs):
            result = reports.download_reports(COMPENDIUM_URL, known_start_dates={known.start_date})
        self.assertEqual([call.args[0] for call in get.call_args_list], urls[:4])
        self.assertEqual(len(logs.records), 3)
        self.assertEqual(result, [dict(source_url="valid", start_date=new[0].start_date,
                                       end_date=new[0].end_date, ipc_weekly=100.30)])

    def test_table_fallback(self):
        text = ("Об оценке индекса потребительских цен с 17 по 23 ноября 2026 года1 "
                "К предыдущей дате регистрации С начала ноября 2026 г. "
                "Индекс потребительских цен (оценка) 100,30 100,60")
        with patch.object(reports, "PdfReader", return_value=Mock(pages=[Mock(extract_text=lambda: text)])):
            self.assertEqual(reports.parse_report(b"%PDF-test")["ipc_weekly"], 100.30)


class WeeklyUpdateTests(unittest.IsolatedAsyncioTestCase):
    async def test_second_run_uses_saved_start_date(self):
        item = WeeklyPublication("https://www.rosstat.gov.ru/test.pdf", "2026-11-17", "2026-11-23")
        record = dict(source_url=item.url, start_date=item.start_date, end_date=item.end_date, ipc_weekly=100.30)
        client = Mock()
        client.post.side_effect = [
            Mock(json=lambda: []), Mock(json=lambda: {"updated": 1}), Mock(json=lambda: [record]),
        ]
        with (patch.object(ipc_service, "get_db_repository_client", return_value=client),
              patch.object(reports, "fetch_weekly_publications", return_value=[item]),
              patch.object(requests, "get") as get,
              patch.object(reports, "parse_report", return_value=record)):
            service = ipc_service.IpcService()
            await service.upload_and_parce_ipc_weekly_reports()
            self.assertEqual(await service.upload_and_parce_ipc_weekly_reports(), {"updated": 0})
        get.assert_called_once()
        self.assertEqual([call.args[0] for call in client.post.call_args_list],
                         ["/api/ipc_weekly_get", "/api/ipc_weekly_update", "/api/ipc_weekly_get"])
        self.assertEqual(client.post.call_args_list[1].kwargs["json"], [record])
