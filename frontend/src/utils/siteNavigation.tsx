import type { SiteNavigationItem } from '../components/common/SiteNavigationDrawer';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import ShowChartIcon from '@mui/icons-material/ShowChart';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import ArticleIcon from '@mui/icons-material/Article';
import SchoolIcon from '@mui/icons-material/School';
import SmartToyIcon from '@mui/icons-material/SmartToy';

/**
 * Общий модуль навигации по разделам сайта.
 * Используется и главной страницей, и страницей диалога с ИИ-ассистентом,
 * чтобы боковая панель сохранялась и вела себя одинаково на всех страницах.
 */

export type SiteViewMode = 'HUB' | 'TABLE';
export type SiteForecastSubView =
  | 'macro-dashboard'
  | 'zerocupon'
  | 'forecast'
  | 'ruonia'
  | 'keyrate'
  | 'inflation-expectations'
  | 'ipc'
  | 'sustainable-inflation';
export type SiteComparisonSubView = 'comparison' | 'spread-analysis';
export type SitePortfolioModule = 'HUB' | 'PORTFOLIO' | 'CALENDAR' | 'ANALYTICS' | 'DEALS';

type HomePageView = {
  viewMode: SiteViewMode;
  currentTab: number;
  forecastSubView: SiteForecastSubView | null;
  comparisonSubView: SiteComparisonSubView | null;
  portfolioModule: SitePortfolioModule;
};

const DEFAULT_HOME_PAGE_VIEW: HomePageView = {
  viewMode: 'HUB',
  currentTab: 0,
  forecastSubView: null,
  comparisonSubView: null,
  portfolioModule: 'HUB',
};

export const getSiteNavigationUrl = (id: string, articleSlug?: string | null): string => {
  if (id === 'home') return '/';
  if (id === 'chat') return '/agent';
  const params = new URLSearchParams({ section: id });
  if (id === 'blog' && articleSlug) params.set('article', articleSlug);
  return `/?${params}`;
};

export const siteNavigationItems: SiteNavigationItem[] = [
  {
    id: 'home',
    label: 'Центр управления',
    group: 'data',
    icon: <HomeOutlinedIcon />,
  },
  {
    id: 'market',
    label: 'Рынок облигаций',
    group: 'data',
    icon: <ShowChartIcon />,
  },
  {
    id: 'forecasts',
    label: 'Прогнозы',
    group: 'data',
    icon: <TrendingUpIcon />,
    children: [
      { id: 'forecast:macro-dashboard', label: 'Макроэкономический обзор' },
      { id: 'forecast:zerocupon', label: 'Кривая бескупонной доходности' },
      { id: 'forecast:forecast', label: 'Среднесрочный прогноз Банка России' },
      { id: 'forecast:ruonia', label: 'Ставка RUONIA' },
      { id: 'forecast:keyrate', label: 'Ключевая ставка ЦБ' },
      { id: 'forecast:inflation-expectations', label: 'Инфляционные ожидания' },
      { id: 'forecast:ipc', label: 'Индекс потребительских цен' },
      { id: 'forecast:sustainable-inflation', label: 'Устойчивая инфляция' },
    ],
  },
  {
    id: 'portfolio',
    label: 'Мой портфель',
    group: 'work',
    icon: <AccountBalanceWalletIcon />,
    requiresAuth: true,
    children: [
      { id: 'portfolio:holdings', label: 'Портфель облигаций' },
      { id: 'portfolio:deals', label: 'Сделки' },
      { id: 'portfolio:calendar', label: 'Календарь выплат' },
      { id: 'portfolio:analytics', label: 'Аналитика портфеля' },
    ],
  },
  {
    id: 'comparison',
    label: 'Сравнение',
    group: 'work',
    icon: <CompareArrowsIcon />,
    children: [
      { id: 'comparison:comparison', label: 'Сравнение облигаций' },
      { id: 'comparison:spread-analysis', label: 'Анализ кривой спредов' },
    ],
  },
  {
    id: 'blog',
    label: 'Блог',
    group: 'content',
    icon: <ArticleIcon />,
  },
  {
    id: 'guide',
    label: 'Гид по выбору облигаций',
    group: 'content',
    icon: <SchoolIcon />,
  },
  {
    id: 'chat',
    label: 'Чат с ИИ',
    group: 'content',
    icon: <SmartToyIcon />,
  },
];

export const getSiteNavigationItems = (authenticated: boolean): SiteNavigationItem[] =>
  siteNavigationItems.filter((item) => !item.requiresAuth || authenticated);

export const isPortfolioNavigationId = (id: string): boolean =>
  id === 'portfolio' || id.startsWith('portfolio:');

/**
 * Преобразует id раздела из URL в состояние главной страницы.
 */
export const resolveSiteNavigationTarget = (id: string): HomePageView => {
  const tab = (currentTab: number, overrides: Partial<HomePageView> = {}): HomePageView => ({
    viewMode: 'TABLE',
    currentTab,
    forecastSubView: null,
    comparisonSubView: null,
    portfolioModule: 'HUB',
    ...overrides,
  });

  switch (id) {
    case 'home':
      return DEFAULT_HOME_PAGE_VIEW;
    case 'market':
      return tab(0);
    case 'forecasts':
      return tab(2);
    case 'forecast:macro-dashboard':
      return tab(2, { forecastSubView: 'macro-dashboard' });
    case 'forecast:zerocupon':
      return tab(2, { forecastSubView: 'zerocupon' });
    case 'forecast:forecast':
      return tab(2, { forecastSubView: 'forecast' });
    case 'forecast:ruonia':
      return tab(2, { forecastSubView: 'ruonia' });
    case 'forecast:keyrate':
      return tab(2, { forecastSubView: 'keyrate' });
    case 'forecast:inflation-expectations':
      return tab(2, { forecastSubView: 'inflation-expectations' });
    case 'forecast:ipc':
      return tab(2, { forecastSubView: 'ipc' });
    case 'forecast:sustainable-inflation':
      return tab(2, { forecastSubView: 'sustainable-inflation' });
    case 'portfolio':
      return tab(3);
    case 'portfolio:holdings':
      return tab(3, { portfolioModule: 'PORTFOLIO' });
    case 'portfolio:deals':
      return tab(3, { portfolioModule: 'DEALS' });
    case 'portfolio:calendar':
      return tab(3, { portfolioModule: 'CALENDAR' });
    case 'portfolio:analytics':
      return tab(3, { portfolioModule: 'ANALYTICS' });
    case 'comparison':
      return tab(4);
    case 'comparison:comparison':
      return tab(4, { comparisonSubView: 'comparison' });
    case 'comparison:spread-analysis':
      return tab(4, { comparisonSubView: 'spread-analysis' });
    case 'blog':
      return tab(5);
    case 'guide':
      return tab(6);
    default:
      return DEFAULT_HOME_PAGE_VIEW;
  }
};
