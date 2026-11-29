"""Тесты резолвера ссылки на Excel-файл оценок трендовой инфляции."""

import unittest

from conversion_service.app.utils.cbr_inflation_data_links_parser import (
    InflationDataFileLink,
    extract_inflation_data_link,
)


class ExtractInflationDataLinkTests(unittest.TestCase):
    def test_finds_link_by_section_title_not_file_name(self) -> None:
        html = """
        <div class="document-regular">
            <a href="/Content/Document/File/108632/indicators_cpd.xlsx">
                <span class="document-regular_name_visible">
                    Показатели сезонно сглаженной динамики потребительских цен
                </span>
            </a>
        </div>
        <div class="document-regular">
            <a href="/Content/Document/File/108633/renamed_file_2026.xlsx">
                <span class="document-regular_name_visible">
                    Оценки трендовой инфляции и модифицированных показателей базовой инфляции
                </span>
            </a>
        </div>
        """

        link = extract_inflation_data_link(html)

        self.assertIsNotNone(link)
        self.assertEqual(
            link,
            InflationDataFileLink(
                url="https://cbr.ru/Content/Document/File/108633/renamed_file_2026.xlsx",
                title=(
                    "Оценки трендовой инфляции и модифицированных показателей "
                    "базовой инфляции"
                ),
            ),
        )

    def test_handles_html_entities_and_extra_spaces_in_title(self) -> None:
        html = """
        <div class="document-regular">
            <a href="/Content/Document/File/1/est_infl.xlsx">
                <span class="document-regular_name_visible">
                    Оценки&nbsp;трендовой инфляции и
                    модифицированных показателей базовой инфляции
                </span>
            </a>
        </div>
        """

        link = extract_inflation_data_link(html)

        self.assertIsNotNone(link)
        self.assertEqual(link.url, "https://cbr.ru/Content/Document/File/1/est_infl.xlsx")

    def test_accepts_slightly_changed_title_by_key_markers(self) -> None:
        html = """
        <div class="document-regular">
            <a href="/Content/Document/File/42/est_infl_new.xlsx">
                <span class="document-regular_name_visible">
                    Оценка трендовой инфляции и модифицированного показателя базовой инфляции
                </span>
            </a>
        </div>
        """

        link = extract_inflation_data_link(html)

        self.assertIsNotNone(link)
        self.assertEqual(link.url, "https://cbr.ru/Content/Document/File/42/est_infl_new.xlsx")

    def test_returns_none_without_target_section(self) -> None:
        html = """
        <div class="document-regular">
            <a href="/Content/Document/File/1/meth_cpi.pdf">
                <span class="document-regular_name_visible">
                    Методика сезонной корректировки индекса потребительских цен
                </span>
            </a>
        </div>
        """

        self.assertIsNone(extract_inflation_data_link(html))

    def test_ignores_target_section_without_excel_file(self) -> None:
        html = """
        <div class="document-regular">
            <a href="/Content/Document/File/1/est_infl.pdf">
                <span class="document-regular_name_visible">
                    Оценки трендовой инфляции и модифицированных показателей базовой инфляции
                </span>
            </a>
        </div>
        """

        self.assertIsNone(extract_inflation_data_link(html))

    def test_resolves_absolute_link(self) -> None:
        html = """
        <div class="document-regular">
            <a href="https://cbr.ru/Content/Document/File/7/est_infl.xlsx">
                <span class="document-regular_name_visible">
                    Оценки трендовой инфляции и модифицированных показателей базовой инфляции
                </span>
            </a>
        </div>
        """

        link = extract_inflation_data_link(html)

        self.assertIsNotNone(link)
        self.assertEqual(link.url, "https://cbr.ru/Content/Document/File/7/est_infl.xlsx")


if __name__ == "__main__":
    unittest.main()
