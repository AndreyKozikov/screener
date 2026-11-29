import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Container, Box, Typography, AppBar, Toolbar, Button, CircularProgress, IconButton, Card, CardContent } from '@mui/material';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import RefreshIcon from '@mui/icons-material/Refresh';
import FeedbackIcon from '@mui/icons-material/Feedback';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import ShowChartIcon from '@mui/icons-material/ShowChart';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import TimelineIcon from '@mui/icons-material/Timeline';
import AnalyticsIcon from '@mui/icons-material/Analytics';
import ArticleIcon from '@mui/icons-material/Article';
import { HubCard } from '../components/portfolio/HubCard';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { RefreshDataDialog } from '../components/common/RefreshDataDialog';
import { DATA_REFRESH_TASKS } from '../config/dataRefreshTasks';
import { ForecastFileDialog } from '../components/common/ForecastFileDialog';
import { FeedbackDialog } from '../components/common/FeedbackDialog';
import { HelpDialog, type HelpSection } from '../components/common/HelpDialog';
import { SiteNavigationDrawer } from '../components/common/SiteNavigationDrawer';
import { HubCardIllustration, type HubCardIllustrationVariant } from '../components/common/HubCardIllustration';
import { HubQueryBar } from '../components/common/HubQueryBar';
import { homePageInset, homePageTypography } from '../theme/theme';
import { useAgentStore } from '../stores/agentStore';
import {
  getSiteNavigationItems,
  getSiteNavigationUrl,
  isPortfolioNavigationId,
  resolveSiteNavigationTarget,
} from '../utils/siteNavigation';
import {
  clearAuthSession,
  isAuthenticated,
  PORTFOLIO_AUTH_REDIRECT_STATE,
} from '../utils/auth';
import { useAdminCapabilities } from '../contexts/adminCapabilitiesContext';
import { parseMarketFiltersUrl } from '../utils/agentDeepLink';
import { refreshBondsData, refreshCouponsData } from '../api/bonds';
import { refreshFloatersData } from '../api/edisclosure';
import { refreshZerocuponData } from '../api/zerocupon';
import { refreshRatingsData } from '../api/rating';
import { refreshRuoniaData } from '../api/ruonia';
import { uploadForecastPdf } from '../api/forecast';
import { refreshEmitentsData } from '../api/emitent';
import { refreshTradingHistory } from '../api/tradingHistory';
import { getDashboardRates, type MacroRatesResponse } from '../api/dashboard';
import { refreshCurrencyRates } from '../api/currency';
import { loadKeyRateData } from '../api/keyrate';
import { uploadAndParseIpcFile, uploadAndParseIpcByUrl, uploadIpcWeekly } from '../api/ipc';
import { uploadAndParseInflationExpectationsFile, uploadAndParseInflationExpectationsByUrl } from '../api/inflationExpectations';
import { uploadAndParseInflationFile, uploadAndParseInflationByUrl } from '../api/inflation';
import { useUiStore } from '../stores/uiStore';
import { useBondsStore } from '../stores/bondsStore';
import { useFiltersStore } from '../stores/filtersStore';
import { submitFeedback } from '../api/feedback';

const marketDateFormatter = new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC' });
const portfolioSections = {
  HUB: 'portfolio',
  PORTFOLIO: 'portfolio:holdings',
  DEALS: 'portfolio:deals',
  CALENDAR: 'portfolio:calendar',
  ANALYTICS: 'portfolio:analytics',
} as const;
const dashboardIconButtonSx = {
  color: '#29476F',
  width: { xs: 30, sm: 38 },
  height: { xs: 30, sm: 38 },
  '&::before': {
    content: '""',
    position: 'absolute',
    inset: 0,
    borderRadius: 'inherit',
    bgcolor: 'rgba(255,255,255,0.42)',
    border: '1px solid rgba(255,255,255,0.72)',
    pointerEvents: 'none',
  },
  '&:hover': { bgcolor: 'transparent' },
  '&:hover::before': { bgcolor: 'rgba(255,255,255,0.72)' },
  '& > svg, & > .MuiCircularProgress-root': { position: 'relative' },
  '@media (max-width: 599px), (pointer: coarse)': {
    width: 'var(--dashboard-icon-hit-width, 44px)',
    height: 44,
    '&::before': {
      top: { xs: 7, sm: 3 },
      bottom: { xs: 7, sm: 3 },
      left: { xs: 'calc((var(--dashboard-icon-hit-width, 44px) - 30px) / 2)', sm: 3 },
      right: { xs: 'calc((var(--dashboard-icon-hit-width, 44px) - 30px) / 2)', sm: 3 },
    },
  },
} as const;

const BondsTable = React.lazy(() => import('../components/bonds/BondsTable').then(({ BondsTable: component }) => ({ default: component })));
const ZerocuponTable = React.lazy(() => import('../components/zerocupon/ZerocuponTable').then(({ ZerocuponTable: component }) => ({ default: component })));
const ForecastTable = React.lazy(() => import('../components/forecast/ForecastTable').then(({ ForecastTable: component }) => ({ default: component })));
const RuoniaTable = React.lazy(() => import('../components/ruonia/RuoniaTable').then(({ RuoniaTable: component }) => ({ default: component })));
const KeyRateTable = React.lazy(() => import('../components/keyrate/KeyRateTable').then(({ KeyRateTable: component }) => ({ default: component })));
const Workbench = React.lazy(() => import('../components/portfolio/Workbench').then(({ Workbench: component }) => ({ default: component })));
const ComparisonTable = React.lazy(() => import('../components/bonds/ComparisonTable').then(({ ComparisonTable: component }) => ({ default: component })));
const SpreadAnalysis = React.lazy(() => import('../components/bonds/SpreadAnalysis').then(({ SpreadAnalysis: component }) => ({ default: component })));
const InflationExpectationsChart = React.lazy(() => import('../components/inflationExpectations/InflationExpectationsChart').then(({ InflationExpectationsChart: component }) => ({ default: component })));
const IpcPage = React.lazy(() => import('../components/ipc/IpcPage').then(({ IpcPage: component }) => ({ default: component })));
const SustainableInflationPage = React.lazy(() => import('../components/inflation/SustainableInflationPage').then(({ SustainableInflationPage: component }) => ({ default: component })));
const MacroDashboard = React.lazy(() => import('../components/forecast/MacroDashboard').then(({ MacroDashboard: component }) => ({ default: component })));
const BondSelectionGuidePage = React.lazy(() => import('./BondSelectionGuidePage'));
const BlogPage = React.lazy(() => import('./BlogPage').then(({ BlogPage: component }) => ({ default: component })));

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const agentSendNew = useAgentStore((state) => state.sendNew);
  const triggerDataRefresh = useUiStore((state) => state.triggerDataRefresh);
  const refreshDialogRequested = useUiStore((state) => state.refreshDialogRequested);
  const clearRefreshDialogRequest = useUiStore((state) => state.clearRefreshDialogRequest);
  const setError = useBondsStore((state) => state.setError);
  const [authenticated] = useState(isAuthenticated);
  const { refresh_data: canRefreshData } = useAdminCapabilities();
  const params = new URLSearchParams(location.search);
  const hasMarketDeepLink = params.get('view') === 'bonds';
  const sectionId = hasMarketDeepLink ? 'market' : params.get('section') ?? 'home';
  const portfolioLocked = !authenticated && isPortfolioNavigationId(sectionId);
  const { viewMode, currentTab, forecastSubView, comparisonSubView, portfolioModule } =
    resolveSiteNavigationTarget(portfolioLocked ? 'home' : sectionId);
  const articleSlug = currentTab === 5 ? params.get('article') : null;
  
  // Refresh data dialog state
  const [isRefreshDialogOpen, setIsRefreshDialogOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<Record<string, { status: 'idle' | 'loading' | 'success' | 'error'; error?: string }>>({});
  // Forecast file dialog: when user selects "forecast" and clicks Обновить, open file picker before running refresh
  const [isForecastFileDialogOpen, setIsForecastFileDialogOpen] = useState(false);
  const [pendingRefreshTasks, setPendingRefreshTasks] = useState<string[]>([]);
  const [pendingForceUpdateRatings, setPendingForceUpdateRatings] = useState(false);
  const [pendingForceRefreshCoupons, setPendingForceRefreshCoupons] = useState(false);
  const [pendingIpcFile, setPendingIpcFile] = useState<File | null>(null);
  const [pendingIpcUrl, setPendingIpcUrl] = useState('');
  const [pendingInflationExpectationsFile, setPendingInflationExpectationsFile] = useState<File | null>(null);
  const [pendingInflationExpectationsUrl, setPendingInflationExpectationsUrl] = useState('');
  const [pendingInflationFile, setPendingInflationFile] = useState<File | null>(null);
  const [pendingInflationUrl, setPendingInflationUrl] = useState('');
  
  const [isFeedbackDialogOpen, setIsFeedbackDialogOpen] = useState(false);
  const [isHelpDialogOpen, setIsHelpDialogOpen] = useState(false);
  
  // Курсы валют, RUONIA и ключевая ставка приходят одним ответом.
  const [dashboardRates, setDashboardRates] = useState<MacroRatesResponse | null>(null);
  const [dashboardRatesStatus, setDashboardRatesStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const dashboardRatesRequest = useRef(0);


  useEffect(() => {
    if (!refreshDialogRequested) return;
    setIsRefreshDialogOpen(true);
    clearRefreshDialogRequest();
  }, [refreshDialogRequested, clearRefreshDialogRequest]);

  useEffect(() => {
    if (portfolioLocked) {
      navigate('/login', { replace: true, state: { ...PORTFOLIO_AUTH_REDIRECT_STATE, section: sectionId } });
    }
  }, [navigate, portfolioLocked, sectionId]);

  // Обработка «глубокой ссылки» из чата агента: /?view=bonds&yield_min=...&...
  // применяет фильтры поиска и оставляет адрес раздела.
  const marketFiltersHandledKey = useRef<string | null>(null);
  useEffect(() => {
    if (!hasMarketDeepLink || marketFiltersHandledKey.current === location.key) return;
    marketFiltersHandledKey.current = location.key;
    const partialFilters = parseMarketFiltersUrl(location.search);
    if (partialFilters) useFiltersStore.getState().applyExternalFilters(partialFilters);
    navigate(getSiteNavigationUrl('market'), { replace: true });
  }, [hasMarketDeepLink, location.key, location.search, navigate]);

  const loadDashboardRates = useCallback(async () => {
    const request = ++dashboardRatesRequest.current;
    setDashboardRatesStatus('loading');
    try {
      const data = await getDashboardRates();
      if (request === dashboardRatesRequest.current) {
        setDashboardRates(data);
        setDashboardRatesStatus('ready');
      }
    } catch (error) {
      console.error('Не удалось загрузить курсы и ставки:', error);
      if (request === dashboardRatesRequest.current) setDashboardRatesStatus('error');
    }
  }, []);

  useEffect(() => {
    void loadDashboardRates();
  }, [loadDashboardRates]);

  const handleRefreshDataClick = () => {
    setIsRefreshDialogOpen(true);
  };

  const handleRefreshConfirm = async (
    selectedTasks: string[],
    forceUpdateRatings?: boolean,
    forceRefreshCoupons?: boolean,
    forecastFile?: File | null,
    floatersProvider?: string,
    ipcFile?: File | null,
    inflationExpectationsFile?: File | null,
    inflationFile?: File | null,
    inflationExpectationsUrl?: string,
    inflationUrl?: string,
    ipcUrl?: string,
  ) => {
    if (selectedTasks.length === 0) {
      return;
    }

    // If forecast is selected but no file yet — open file selection dialog first
    if (selectedTasks.includes('forecast') && forecastFile === undefined) {
      setPendingRefreshTasks(selectedTasks);
      setPendingForceUpdateRatings(forceUpdateRatings ?? false);
      setPendingForceRefreshCoupons(forceRefreshCoupons ?? false);
      setPendingIpcFile(ipcFile ?? null);
      setPendingIpcUrl(ipcUrl ?? '');
      setPendingInflationExpectationsFile(inflationExpectationsFile ?? null);
      setPendingInflationExpectationsUrl(inflationExpectationsUrl ?? '');
      setPendingInflationFile(inflationFile ?? null);
      setPendingInflationUrl(inflationUrl ?? '');
      setIsForecastFileDialogOpen(true);
      return;
    }

    setIsRefreshing(true);
    setError(null);
    
    // Initialize status for all selected tasks
    const initialStatus: Record<string, { status: 'idle' | 'loading' | 'success' | 'error'; error?: string }> = {};
    selectedTasks.forEach(taskId => {
      initialStatus[taskId] = { status: 'loading' };
    });
    setRefreshStatus(initialStatus);

    const forecastFileRef = forecastFile ?? null;
    const ipcFileRef = ipcFile ?? null;
    const ipcUrlRef = (ipcUrl ?? '').trim() || null;
    const inflationExpectationsFileRef = inflationExpectationsFile ?? null;
    const inflationFileRef = inflationFile ?? null;
    const inflationExpectationsUrlRef = (inflationExpectationsUrl ?? '').trim() || null;
    const inflationUrlRef = (inflationUrl ?? '').trim() || null;

    // Define task handlers
    const taskHandlers: Record<string, () => Promise<void>> = {
      bonds: async () => {
        await refreshBondsData();
        triggerDataRefresh();
      },
      zerocupon: async () => {
        // Refresh the database yield curve through conversion_service.
        await refreshZerocuponData(true);
      },
      ratings: async () => {
        await refreshRatingsData(forceUpdateRatings || false);
      },
      emitents: async () => {
        await refreshEmitentsData();
      },
      coupons: async () => {
        await refreshCouponsData(forceRefreshCoupons || false);
      },
      currency: async () => {
        await refreshCurrencyRates();
      },
      ruonia: async () => {
        await refreshRuoniaData();
      },
      'trading-history': async () => {
        await refreshTradingHistory();
      },
      keyrate: async () => {
        await loadKeyRateData();
      },
      forecast: async () => {
        if (forecastFileRef) {
          await uploadForecastPdf(forecastFileRef);
        }
      },
      floaters: async () => {
        await refreshFloatersData(floatersProvider ?? 'gemini');
      },
      ipc: async () => {
        if (ipcFileRef) {
          await uploadAndParseIpcFile(ipcFileRef);
        } else if (ipcUrlRef) {
          await uploadAndParseIpcByUrl(ipcUrlRef);
        } else {
          throw new Error('Не выбран файл и не указана ссылка для обновления ИПЦ');
        }
      },
      'ipc-weekly': async () => {
        await uploadIpcWeekly();
      },
      'inflation-expectations': async () => {
        if (inflationExpectationsFileRef) {
          await uploadAndParseInflationExpectationsFile(inflationExpectationsFileRef);
        } else if (inflationExpectationsUrlRef) {
          await uploadAndParseInflationExpectationsByUrl(inflationExpectationsUrlRef);
        } else {
          throw new Error('Не выбран файл и не указана ссылка для обновления инфляционных ожиданий');
        }
      },
      inflation: async () => {
        if (inflationFileRef) {
          await uploadAndParseInflationFile(inflationFileRef);
        } else if (inflationUrlRef) {
          await uploadAndParseInflationByUrl(inflationUrlRef);
        } else {
          throw new Error('Не выбран файл и не указана ссылка для обновления данных по инфляции');
        }
      },
    };

    // Execute all selected tasks in parallel
    const promises = selectedTasks.map(async (taskId) => {
      const handler = taskHandlers[taskId];
      if (!handler) {
        setRefreshStatus(prev => ({
          ...prev,
          [taskId]: { status: 'error', error: 'Неизвестная задача' },
        }));
        return;
      }

      try {
        await handler();
        setRefreshStatus(prev => ({
          ...prev,
          [taskId]: { status: 'success' },
        }));
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Неизвестная ошибка';
        console.error(`Failed to refresh ${taskId}`, error);
        setRefreshStatus(prev => ({
          ...prev,
          [taskId]: { status: 'error', error: errorMessage },
        }));
      }
    });

    // Wait for all tasks to complete
    await Promise.allSettled(promises);

    // Обновить плашку одним запросом, если обновляли курсы/RUONIA/ключевую ставку
    const panelTasks = ['currency', 'ruonia', 'keyrate'];
    if (selectedTasks.some((id) => panelTasks.includes(id))) {
      await loadDashboardRates();
    }

    setIsRefreshing(false);
  };

  // Get current tab name
  const getCurrentTabName = (): string => {
    if (currentTab === 2 && forecastSubView === 'macro-dashboard') {
      return 'Макроэкономический обзор';
    }
    if (currentTab === 2 && forecastSubView === 'sustainable-inflation') {
      return 'Устойчивая инфляция';
    }
    const tabNames = [
      'Скринер облигаций',
      'Кривая бескупонной доходности',
      'Среднесрочный прогноз Банка России',
      'Мой портфель',
      'Сравнение облигаций',
    ];
    return tabNames[currentTab] || 'Центр управления';
  };

  const handleFeedbackClick = () => {
    setIsFeedbackDialogOpen(true);
  };

  const handleFeedbackSend = async (text: string, tabName: string) => {
    await submitFeedback(text, tabName);
  };

  const handleSiteNavigationSelect = (id: string) => {
    if (isPortfolioNavigationId(id) && !authenticated) {
      navigate('/login', { state: { ...PORTFOLIO_AUTH_REDIRECT_STATE, section: id } });
      return;
    }
    const url = getSiteNavigationUrl(id);
    if (url !== location.pathname + location.search) navigate(url);
  };

  // Determine current help section based on view state
  const getCurrentHelpSection = (): HelpSection => {
    if (viewMode === 'HUB') {
      return 'default';
    }

    // Determine section based on currentTab and subviews
    if (currentTab === 0) {
      // Рынок Облигаций
      return 'bonds-table';
    } else if (currentTab === 2) {
      // Прогнозы
      if (forecastSubView === null || forecastSubView === 'macro-dashboard') {
        return 'macro-dashboard';
      } else if (forecastSubView === 'zerocupon') {
        return 'zerocupon';
      } else if (forecastSubView === 'forecast') {
        return 'forecast';
      } else if (forecastSubView === 'ruonia') {
        return 'ruonia';
      } else if (forecastSubView === 'keyrate') {
        return 'keyrate';
      }
      return 'default';
    } else if (currentTab === 3) {
      // Мой Портфель
      return 'portfolio';
    } else if (currentTab === 4) {
      // Сравнение
      if (comparisonSubView === 'comparison') {
        return 'comparison-bonds';
      } else if (comparisonSubView === 'spread-analysis') {
        return 'spread-analysis';
      }
      return 'default';
    }

    return 'default';
  };

  const handleHelpClick = () => {
    setIsHelpDialogOpen(true);
  };

  // Карточки разделов на главной странице.
  const hubCards: Array<{
    title: string;
    description: string;
    icon: React.ReactNode;
    color: string;
    illustration: HubCardIllustrationVariant;
    section: string;
  }> = [
    {
      title: 'Рынок облигаций',
      description: 'Поиск и фильтры',
      icon: <ShowChartIcon sx={{ fontSize: 32 }} />,
      color: '#1976d2',
      illustration: 'market',
      section: 'market',
    },
    ...(authenticated
      ? [{
          title: 'Мой портфель',
          description: 'Управление инвестициями',
          icon: <AccountBalanceWalletIcon sx={{ fontSize: 32 }} />,
          color: '#4caf50',
          illustration: 'portfolio' as HubCardIllustrationVariant,
          section: 'portfolio',
        }]
      : []),
    {
      title: 'Прогнозы',
      description: 'Ставки, инфляция и прогнозы ЦБ',
      icon: <TrendingUpIcon sx={{ fontSize: 32 }} />,
      color: '#ff9800',
      illustration: 'forecast',
      section: 'forecasts',
    },
    {
      title: 'Сравнение',
      description: 'Показатели и спреды',
      icon: <CompareArrowsIcon sx={{ fontSize: 32 }} />,
      color: '#9c27b0',
      illustration: 'comparison',
      section: 'comparison',
    },
    {
      title: 'Блог',
      description: 'Статьи о рынке облигаций',
      icon: <ArticleIcon sx={{ fontSize: 32 }} />,
      color: '#00acc1',
      illustration: 'blog',
      section: 'blog',
    },
  ];

  const marketMetrics = [
    { key: 'EUR', label: 'EUR', flag: '🇪🇺', value: dashboardRates?.rates.EUR?.rate, percent: false },
    { key: 'USD', label: 'USD', flag: '🇺🇸', value: dashboardRates?.rates.USD?.rate, percent: false },
    { key: 'CNY', label: 'Юань (CNY)', flag: '🇨🇳', value: dashboardRates?.rates.CNY?.rate, percent: false },
    { key: 'RUONIA', label: 'RUONIA', flag: '%', value: dashboardRates?.ruonia_rate, percent: true, date: dashboardRates?.ruonia_date },
    { key: 'KEYRATE', label: 'Ключевая ставка', flag: '%', value: dashboardRates?.key_rate, percent: true, date: dashboardRates?.key_rate_date },
  ];

  const isForecastOverview = viewMode === 'TABLE' && currentTab === 2 && (forecastSubView === null || forecastSubView === 'macro-dashboard');
  const isCbrForecastSection = viewMode === 'TABLE' && currentTab === 2 && forecastSubView === 'forecast';
  const isBondMarketSection = viewMode === 'TABLE' && currentTab === 0;
  const isReadingSection = viewMode === 'TABLE' && (currentTab === 5 || currentTab === 6);
  const usesGlassSurface = viewMode === 'HUB' || isBondMarketSection || isForecastOverview || isCbrForecastSection || isReadingSection;
  const activeNavigationId = viewMode === 'HUB' ? 'home' : sectionId;

  return (
    <Box sx={{
      display: 'flex',
      height: '100vh',
      width: '100%',
      overflow: 'hidden',
      '@supports (height: 100dvh)': { height: '100dvh' },
      bgcolor: usesGlassSurface ? '#EAF3FF' : '#F4F7FD',
      backgroundImage: usesGlassSurface ? 'linear-gradient(180deg, rgba(236,244,255,0.08), rgba(236,244,255,0.18)), url("/images/bond-glass-background.png")' : 'none',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    }}>
      <SiteNavigationDrawer
        activeId={activeNavigationId}
        items={getSiteNavigationItems(authenticated)}
        onSelect={handleSiteNavigationSelect}
        onOpenAdmin={() => navigate('/admin')}
      />

      <Box sx={{
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 0',
        minWidth: 0,
        minHeight: 0,
        height: '100%',
        overflowY: 'auto',
        overscrollBehaviorY: 'contain',
      }}>
      {/* Compact App Bar */}
      <AppBar 
        position="sticky"
        elevation={0}
        sx={{
          top: 0,
          zIndex: (theme) => theme.zIndex.appBar,
          bgcolor: usesGlassSurface ? 'rgba(255,255,255,0.48)' : '#FFFFFF',
          color: '#10264A',
          borderBottom: '1px solid rgba(255,255,255,0.72)',
          backdropFilter: 'blur(20px)',
        }}
      >
        <Toolbar sx={{ minHeight: { xs: '52px !important', md: '62px !important' }, px: { xs: 1, md: 3.5 }, py: { xs: viewMode === 'TABLE' ? 0.5 : 0, md: 0 } }}>
          <Box sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', md: 'auto minmax(0, 1fr) auto' },
            alignItems: 'center',
            columnGap: { xs: 0.5, md: 1.5 },
            rowGap: { xs: 0.4, md: 0 },
            width: '100%',
            maxWidth: 1660,
            mx: 'auto',
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.75, sm: 1.5 }, gridColumn: '1 / 2', gridRow: '1 / 2', minWidth: 0 }}>
              <AccountBalanceIcon sx={{ fontSize: { xs: 22, sm: 27 }, color: '#17345B' }} />
              <Typography 
                variant="body1" 
                component="h1" 
                fontWeight={600}
                sx={{
                  fontFamily: 'var(--app-font-family)',
                  letterSpacing: '0.005em',
                  fontSize: viewMode === 'HUB'
                    ? { xs: homePageTypography.caption, sm: homePageTypography.body }
                    : { xs: '0.75rem', sm: '1rem' },
                  overflowWrap: 'anywhere',
                }}
              >
                Центр управления
              </Typography>
            </Box>
            <Box sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: { xs: 0.25, sm: 0.75 },
              gridColumn: { xs: '2 / 3', md: '3 / 4' },
              gridRow: '1 / 2',
              [`@media (max-width: ${canRefreshData ? 391 : 349}px)`]: { '--dashboard-icon-hit-width': '30px' },
            }}>
              <Button size="small" onClick={() => {
                if (isAuthenticated()) {
                  clearAuthSession();
                  window.location.reload();
                } else navigate('/login');
               }} sx={{ minWidth: 0, color: '#29476F', textTransform: 'none', px: 1, '@media (max-width: 599px), (pointer: coarse)': { minHeight: 44 } }}>
                {authenticated ? 'Выйти' : 'Войти'}
              </Button>
              {canRefreshData && (
                <IconButton
                  size="small"
                  aria-label="Обновить данные"
                  onClick={handleRefreshDataClick}
                  disabled={isRefreshing}
                  sx={dashboardIconButtonSx}
                >
                  {isRefreshing ? (
                    <CircularProgress size={18} />
                  ) : (
                    <RefreshIcon sx={{ fontSize: 18 }} />
                  )}
                </IconButton>
              )}
              <IconButton
                size="small"
                aria-label="Обратная связь"
                onClick={handleFeedbackClick}
                sx={dashboardIconButtonSx}
              >
                <FeedbackIcon sx={{ fontSize: 18 }} />
              </IconButton>
              <IconButton
                size="small"
                aria-label="Помощь"
                onClick={handleHelpClick}
                sx={dashboardIconButtonSx}
              >
                <HelpOutlineIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Box>
          </Box>
        </Toolbar>
      </AppBar>

      {/* Main Content */}
      <Box sx={{ 
        flexGrow: 1, 
        bgcolor: usesGlassSurface ? 'transparent' : '#F4F7FD',
        display: 'flex', 
        flexDirection: 'column', 
        width: '100%', 
        ...(viewMode === 'TABLE'
          ? isReadingSection
            ? { minHeight: 'calc(100dvh - 62px)' }
            : {
                height: { xs: 'calc(100vh - 52px)', md: 'calc(100vh - 62px)' },
                '@supports (height: 100dvh)': {
                  height: { xs: 'calc(100dvh - 52px)', md: 'calc(100dvh - 62px)' },
                },
              }
          : {})
      }}>
        <React.Suspense
          fallback={(
            <Box sx={{ flexGrow: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CircularProgress />
            </Box>
          )}
        >
        {viewMode === 'HUB' ? (
          <>
            <Box
              component="section"
              aria-label="Добро пожаловать в BondsScreener"
              sx={{
                minHeight: { xs: 0, sm: 'clamp(150px, 30vh, 285px)' },
                display: 'flex',
                alignItems: 'center',
                color: '#10264A',
              }}
            >
              <Box sx={{
                width: '100%',
                maxWidth: 1660,
                mx: 'auto',
                px: homePageInset,
                py: { xs: 2.5, sm: 1.5, md: 2.5 },
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) minmax(310px, 0.95fr)' },
                alignItems: 'center',
                gap: { xs: 2, sm: 2, md: 4 },
              }}>
                <Box sx={{ minWidth: 0, containerType: 'inline-size' }}>
                  <Typography
                    component="h2"
                    sx={{ fontSize: homePageTypography.title, lineHeight: 1.12, letterSpacing: '0.005em', fontWeight: 700, maxWidth: 620, color: '#10264A', overflowWrap: 'anywhere' }}
                  >
                    Добро пожаловать{' '}
                    <Box component="span" sx={{ display: { xs: 'inline', sm: 'block' } }}>{'в\u00a0BondsScreener'}</Box>
                  </Typography>
                  <Typography sx={{ mt: 1.5, fontSize: homePageTypography.body, lineHeight: 1.5, color: '#263F66', maxWidth: 650 }}>
                    Подбирайте и сравнивайте облигации, следите за рынком и управляйте портфелем.
                  </Typography>
                </Box>

                <Box sx={{ width: '100%', maxWidth: 700, justifySelf: 'end', containerType: 'inline-size' }}>
                  <Box
                    role="group"
                    aria-label="Курсы валют и процентные ставки"
                    aria-live="polite"
                    sx={{
                      position: 'relative',
                      px: { xs: 1, sm: 1.5 },
                      py: { xs: 1, sm: 1.25 },
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      '@container (max-width: 15rem)': { gridTemplateColumns: 'minmax(0, 1fr)' },
                      '@container (min-width: 26rem)': { gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' },
                      alignItems: 'center',
                      border: '1px solid rgba(255,255,255,0.76)',
                      borderRadius: '22px',
                      background: 'rgba(255,255,255,0.46)',
                      boxShadow: '0 14px 34px rgba(68, 104, 171, 0.12), inset 0 1px 0 rgba(255,255,255,0.8)',
                      backdropFilter: 'blur(22px) saturate(145%)',
                    }}
                  >
                    {marketMetrics.map((metric, index) => {
                      const date = metric.percent ? metric.date : dashboardRates?.date;
                      const timestamp = date ? Date.parse(date) : NaN;
                      const formattedDate = Number.isFinite(timestamp) ? marketDateFormatter.format(timestamp) : null;
                      const status = dashboardRatesStatus === 'loading'
                        ? 'Обновляем…'
                        : dashboardRatesStatus === 'error'
                          ? metric.value == null ? 'Не удалось загрузить' : 'Не обновлено'
                          : metric.value == null ? 'Нет данных' : null;
                      return (
                        <Box
                          key={metric.key}
                          sx={{
                            gridColumn: metric.key === 'KEYRATE' ? 'span 2' : 'span 1',
                            minWidth: 0,
                            minHeight: 58,
                            px: 0.75,
                            '@container (max-width: 15rem)': { gridColumn: '1 / -1' },
                            '@container (min-width: 26rem)': { gridColumn: index < 3 ? 'span 2' : 'span 3', px: 1.5 },
                            display: 'flex',
                            alignItems: 'center',
                            gap: { xs: 0.75, sm: 1 },
                            borderBottom: index < 3 ? '1px solid rgba(255,255,255,0.6)' : 'none',
                          }}
                        >
                          <Box
                            sx={{
                              flexShrink: 0,
                              display: 'grid',
                              placeItems: 'center',
                              width: { xs: 32, sm: 38 },
                              height: { xs: 32, sm: 38 },
                              border: '1px solid rgba(255,255,255,0.86)',
                              borderRadius: '50%',
                              bgcolor: 'rgba(255,255,255,0.55)',
                              boxShadow: '0 3px 10px rgba(63, 104, 174, 0.1)',
                              color: '#1769E8',
                              fontSize: metric.percent ? '1rem' : '1.35rem',
                              fontWeight: 700,
                            }}
                          >
                            {metric.flag}
                          </Box>
                          <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                            <Typography sx={{ fontSize: homePageTypography.caption, lineHeight: 1.35, fontWeight: 600, color: '#1D355B' }}>{metric.label}</Typography>
                            <Typography sx={{ mt: 0.1, fontSize: homePageTypography.body, lineHeight: 1.25, fontWeight: 700, color: '#10264A', fontVariantNumeric: 'tabular-nums' }}>
                              {metric.value == null ? '—' : `${metric.value.toFixed(2)}${metric.percent ? '%' : ''}`}
                            </Typography>
                            <Typography sx={{ mt: 0.1, fontSize: dashboardRatesStatus === 'error' ? homePageTypography.body : homePageTypography.caption, lineHeight: 1.4, color: '#587092' }}>
                              {status ?? (metric.percent ? 'годовых' : 'руб. за 1 ед.')}
                              {metric.value != null && formattedDate && ` · ${formattedDate}`}
                            </Typography>
                          </Box>
                        </Box>
                      );
                    })}
                    {dashboardRatesStatus === 'loading' && (
                      <CircularProgress size={14} sx={{ position: 'absolute', right: 8, top: 6, color: '#1769E8' }} />
                    )}
                  </Box>
                </Box>
              </Box>
            </Box>

            <Box
              component="section"
              aria-label="Основные разделы BondsScreener"
              sx={{
                px: homePageInset,
                pb: { xs: 1.5, md: 2.5 },
                position: 'relative',
              }}
            >
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 132px), 1fr))',
                  gap: { xs: 1.5, md: 2 },
                  width: '100%',
                  maxWidth: 1660,
                  mx: 'auto',
                }}
              >
                {hubCards.map((card) => (
                  <Card
                    key={card.section}
                    component={Link}
                    to={getSiteNavigationUrl(card.section)}
                    aria-label={`${card.title}. ${card.description}`}
                    sx={{
                      position: 'relative',
                      display: 'block',
                      minWidth: 0,
                      minHeight: { xs: 'clamp(190px, 30vh, 225px)', md: 'clamp(220px, 32vh, 300px)' },
                      overflow: 'hidden',
                      borderRadius: { xs: '16px', md: '22px' },
                      border: '1px solid rgba(255,255,255,0.82)',
                      background: `linear-gradient(145deg, rgba(255,255,255,0.58), ${card.color}12)`,
                      backdropFilter: 'blur(18px) saturate(145%)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      textDecoration: 'none',
                      boxShadow: '0 8px 24px rgba(73, 105, 160, 0.1), inset 0 1px 0 rgba(255,255,255,0.8)',
                      transition: 'transform 220ms ease, box-shadow 220ms ease, background 220ms ease',
                      '&::before': {
                        content: '""',
                        position: 'absolute',
                        width: 130,
                        height: 130,
                        right: -52,
                        bottom: -60,
                        borderRadius: '50%',
                        background: `radial-gradient(circle, ${card.color}22 0%, ${card.color}00 72%)`,
                        pointerEvents: 'none',
                      },
                      '&:hover, &:focus-visible': {
                        transform: 'translateY(-3px)',
                        background: `linear-gradient(145deg, rgba(255,255,255,0.72), ${card.color}18)`,
                        boxShadow: '0 14px 34px rgba(73, 105, 160, 0.17), inset 0 1px 0 rgba(255,255,255,0.95)',
                      },
                      '&:focus-visible': { outline: `3px solid ${card.color}55`, outlineOffset: 2 },
                      '&:hover .hub-card-arrow, &:focus-visible .hub-card-arrow': { transform: 'translateX(3px)' },
                    }}
                  >
                    <CardContent sx={{ position: 'relative', zIndex: 1, p: { xs: 1.5, md: 2.5 }, pb: { xs: 9, md: 20 }, overflowWrap: 'anywhere' }}>
                      <Box
                        className="hub-card-icon"
                        sx={{
                          display: 'grid',
                          placeItems: 'center',
                          width: { xs: 38, md: 52 },
                          height: { xs: 38, md: 52 },
                          borderRadius: { xs: '10px', md: '13px' },
                          background: `linear-gradient(145deg, ${card.color}, ${card.color}D9)`,
                          color: '#FFFFFF',
                          boxShadow: `0 6px 14px ${card.color}32`,
                        }}
                      >
                        {card.icon}
                      </Box>
                      <Typography component="h3" sx={{ mt: { xs: 1.2, md: 1.8 }, fontSize: homePageTypography.sectionTitle, lineHeight: 1.3, fontWeight: 600, letterSpacing: '0.005em', color: '#10264A' }}>
                        {card.title}
                      </Typography>
                      <Typography sx={{ mt: 0.7, maxWidth: { md: 220 }, fontSize: homePageTypography.body, lineHeight: 1.4, color: '#3E5577' }}>
                        {card.description}
                      </Typography>
                    </CardContent>
                    <Box
                      className="hub-card-illustration"
                      aria-hidden="true"
                      sx={{
                        position: 'absolute',
                        zIndex: 0,
                        left: { xs: 8, md: 12 },
                        right: { xs: 8, md: 12 },
                        bottom: { xs: 8, md: 10 },
                        height: { xs: 62, md: 145 },
                        opacity: 0.92,
                        pointerEvents: 'none',
                        '& svg': { display: 'block', width: '100%', height: '100%' },
                      }}
                    >
                      <HubCardIllustration variant={card.illustration} color={card.color} />
                    </Box>
                    <Box
                      className="hub-card-arrow"
                      sx={{
                        position: 'absolute',
                        zIndex: 2,
                        right: { xs: 10, md: 16 },
                        bottom: { xs: 10, md: 16 },
                        width: { xs: 30, md: 40 },
                        height: { xs: 30, md: 40 },
                        display: 'grid',
                        placeItems: 'center',
                        borderRadius: '50%',
                        border: '1px solid rgba(255,255,255,0.88)',
                        color: card.color,
                        bgcolor: 'rgba(255,255,255,0.52)',
                        boxShadow: '0 3px 10px rgba(66, 99, 155, 0.12)',
                        transition: 'transform 180ms ease',
                        fontSize: { xs: '1.2rem', md: '1.5rem' },
                        lineHeight: 1,
                      }}
                    >
                      →
                    </Box>
                  </Card>
                ))}
              </Box>
            </Box>

            <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', pt: { xs: 0.5, md: 1 } }}>
              <HubQueryBar onSubmit={(q) => {
                void agentSendNew(q);
                navigate('/agent');
              }} />
            </Box>
          </>
        ) : (
          <Container 
            maxWidth={false} 
            sx={{ 
              px: isForecastOverview || isReadingSection ? 0 : isCbrForecastSection ? { xs: 2, md: 3.5, xl: 4.5 } : 2,
              py: isForecastOverview ? 0 : isReadingSection ? { xs: 2, md: 3 } : isBondMarketSection || isCbrForecastSection ? { xs: 1.5, md: 2 } : 3,
              flexGrow: 1, 
              display: 'flex', 
              flexDirection: 'column', 
              width: '100%',
              bgcolor: usesGlassSurface ? 'transparent' : 'grey.50',
            }}
          >
            {/* Tab Content */}
            {currentTab === 0 && (
              <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', gap: 2, minHeight: 0, width: '100%' }}>
                <Box sx={{ flexGrow: 1, minWidth: 0, width: '100%' }}>
                  <ErrorBoundary>
                    <BondsTable />
                  </ErrorBoundary>
                </Box>
              </Box>
            )}

            {currentTab === 2 && (
              <>
                {forecastSubView === null || forecastSubView === 'macro-dashboard' ? (
                  <MacroDashboard />
                ) : (
                  // Forecast Content
                  <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                    {/* Forecast Content */}
                    {forecastSubView === 'zerocupon' && (
                      <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                        <ZerocuponTable />
                      </Box>
                    )}
                    
                    {forecastSubView === 'forecast' && (
                      <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                        <ForecastTable />
                      </Box>
                    )}
                    
                    {forecastSubView === 'ruonia' && (
                      <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                        <RuoniaTable />
                      </Box>
                    )}
                    
                    {forecastSubView === 'keyrate' && (
                      <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                        <KeyRateTable />
                      </Box>
                    )}
                    
                    {forecastSubView === 'inflation-expectations' && (
                      <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                        <InflationExpectationsChart />
                      </Box>
                    )}

                    {forecastSubView === 'ipc' && (
                      <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                        <IpcPage />
                      </Box>
                    )}

                    {forecastSubView === 'sustainable-inflation' && (
                      <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                        <SustainableInflationPage />
                      </Box>
                    )}
                  </Box>
                )}
              </>
            )}

            {currentTab === 3 && authenticated && (
              <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                <Workbench
                  selectedModule={portfolioModule}
                  onSelectedModuleChange={(module) => handleSiteNavigationSelect(portfolioSections[module])}
                />
              </Box>
            )}

            {currentTab === 4 && (
              <>
                {comparisonSubView === null ? (
                  // Comparison Selection Screen
                  <Box
                    sx={{
                      width: '100%',
                      p: 3,
                    }}
                  >
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' }, gap: 3 }}>
                      <HubCard
                        title="Сравнение облигаций"
                        value="—"
                        subtitle="Сопоставление облигаций по ключевым метрикам"
                        icon={<AnalyticsIcon />}
                        color="#1976d2"
                        onClick={() => handleSiteNavigationSelect('comparison:comparison')}
                      />
                      <HubCard
                        title="Анализ кривой спредов"
                        value="—"
                        subtitle="Анализ спредов по эмитентам"
                        icon={<TimelineIcon />}
                        color="#ff9800"
                        onClick={() => handleSiteNavigationSelect('comparison:spread-analysis')}
                      />
                    </Box>
                  </Box>
                ) : (
                  // Comparison Content
                  <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                    {/* Comparison Content */}
                    {comparisonSubView === 'comparison' && (
                      <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                        <ComparisonTable />
                      </Box>
                    )}
                    
                    {comparisonSubView === 'spread-analysis' && (
                      <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                        <SpreadAnalysis />
                      </Box>
                    )}
                  </Box>
                )}
              </>
            )}

            {currentTab === 6 && <BondSelectionGuidePage />}
            {currentTab === 5 && (
              <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                <BlogPage key={articleSlug} slug={articleSlug} onSelect={(slug) => navigate(getSiteNavigationUrl('blog', slug))} />
              </Box>
            )}
          </Container>
        )}
        </React.Suspense>
      </Box>

      {/* Bond Details Drawer */}


      {/* Refresh Data Dialog */}
      <RefreshDataDialog
        open={isRefreshDialogOpen}
        onClose={() => {
          if (!isRefreshing) {
            setIsRefreshDialogOpen(false);
            setRefreshStatus({});
          }
        }}
        onConfirm={(tasks, forceRatings, forceCoupons, floatersProvider, ipcFile, inflationExpectationsFile, inflationFile, inflationExpectationsUrl, inflationUrl, ipcUrl) => handleRefreshConfirm(tasks, forceRatings, forceCoupons, undefined, floatersProvider, ipcFile, inflationExpectationsFile, inflationFile, inflationExpectationsUrl, inflationUrl, ipcUrl)}
        tasks={DATA_REFRESH_TASKS.map(({ id, dialogLabel }) => ({
          id,
          label: dialogLabel,
          checked: false,
        }))}
        isRefreshing={isRefreshing}
        refreshStatus={refreshStatus}
      />

      {/* Forecast file selection: after user chose "Обновить прогноз" and clicked Обновить */}
      <ForecastFileDialog
        open={isForecastFileDialogOpen}
        onClose={() => {
          setIsForecastFileDialogOpen(false);
          setPendingRefreshTasks([]);
          setPendingIpcFile(null);
          setPendingIpcUrl('');
          setPendingInflationExpectationsFile(null);
          setPendingInflationExpectationsUrl('');
          setPendingInflationFile(null);
          setPendingInflationUrl('');
        }}
        onConfirm={(file) => {
          setIsForecastFileDialogOpen(false);
          const tasks = pendingRefreshTasks;
          const savedIpcFile = pendingIpcFile;
          const savedIpcUrl = pendingIpcUrl;
          const savedInflationExpectationsFile = pendingInflationExpectationsFile;
          const savedInflationExpectationsUrl = pendingInflationExpectationsUrl;
          const savedInflationFile = pendingInflationFile;
          const savedInflationUrl = pendingInflationUrl;
          setPendingRefreshTasks([]);
          setPendingIpcFile(null);
          setPendingIpcUrl('');
          setPendingInflationExpectationsFile(null);
          setPendingInflationExpectationsUrl('');
          setPendingInflationFile(null);
          setPendingInflationUrl('');
          void handleRefreshConfirm(tasks, pendingForceUpdateRatings, pendingForceRefreshCoupons, file, undefined, savedIpcFile, savedInflationExpectationsFile, savedInflationFile, savedInflationExpectationsUrl, savedInflationUrl, savedIpcUrl);
        }}
      />

      {/* Feedback Dialog */}
      <FeedbackDialog
        open={isFeedbackDialogOpen}
        onClose={() => setIsFeedbackDialogOpen(false)}
        onSend={handleFeedbackSend}
        tabName={getCurrentTabName()}
      />
      <HelpDialog
        open={isHelpDialogOpen}
        onClose={() => setIsHelpDialogOpen(false)}
        section={getCurrentHelpSection()}
      />
      </Box>
    </Box>
  );
};

export default HomePage;



