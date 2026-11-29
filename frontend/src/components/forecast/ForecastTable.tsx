import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { RowAutoHeightModule } from 'ag-grid-community';
import type { ColDef, GridSizeChangedEvent } from 'ag-grid-community';
import '../bonds/registerGridModules';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-material.css';
import './forecast-table.css';
import {
  Box,
  Card,
  CardContent,
  Button,
  Stack,
  Typography,
  Paper,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Alert,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import AssessmentIcon from '@mui/icons-material/Assessment';
import type { SxProps, Theme } from '@mui/material/styles';
import { fetchForecastData, fetchForecastDates, downloadForecastJson, type ForecastData } from '../../api/forecast';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { ErrorMessage } from '../common/ErrorMessage';
import { EmptyState } from '../common/EmptyState';
import { formatNumber } from '../../utils/formatters';

/** Акцентный цвет раздела «Прогнозы» (совпадает с карточкой на главной) */
const ACCENT_COLOR = '#ff9800';

/** Стеклянная панель в стиле главной страницы */
const glassPanelSx: SxProps<Theme> = {
  position: 'relative',
  borderRadius: { xs: '16px', md: '22px' },
  border: '1px solid rgba(255,255,255,0.82)',
  background: 'linear-gradient(145deg, rgba(255,255,255,0.62), rgba(255,255,255,0.46))',
  backdropFilter: 'blur(22px) saturate(145%)',
  boxShadow: '0 14px 34px rgba(68, 104, 171, 0.12), inset 0 1px 0 rgba(255,255,255,0.8)',
  overflow: 'hidden',
};

const tableTitleSx: SxProps<Theme> = {
  mb: { xs: 1.25, md: 1.75 },
  fontSize: { xs: '0.98rem', md: '1.12rem' },
  lineHeight: 1.3,
  fontWeight: 650,
  letterSpacing: '0.005em',
  color: '#10264A',
};

const glassControlSx: SxProps<Theme> = {
  '& .MuiInputLabel-root': { color: '#3E5577', fontWeight: 500 },
  '& .MuiInputLabel-root.Mui-focused': { color: '#1769E8' },
  '& .MuiOutlinedInput-root': {
    minHeight: 44,
    borderRadius: '999px',
    color: '#10264A',
    fontWeight: 600,
    bgcolor: 'rgba(255,255,255,0.5)',
    backdropFilter: 'blur(14px)',
    transition: 'background-color 180ms ease, box-shadow 180ms ease',
    '& fieldset': { borderColor: 'rgba(255,255,255,0.9)' },
    '&:hover': { bgcolor: 'rgba(255,255,255,0.72)' },
    '&:hover fieldset': { borderColor: 'rgba(23, 105, 232, 0.35)' },
    '&.Mui-focused fieldset': { borderColor: '#1769E8', borderWidth: 1.5 },
    '&.Mui-focused': { boxShadow: '0 0 0 4px rgba(23, 105, 232, 0.12)' },
  },
  '& .MuiSelect-icon': { color: '#29476F' },
};

const glassMenuSx: SxProps<Theme> = {
  mt: 0.75,
  borderRadius: '16px',
  border: '1px solid rgba(255,255,255,0.86)',
  background: 'rgba(255,255,255,0.86)',
  backdropFilter: 'blur(22px) saturate(145%)',
  boxShadow: '0 14px 34px rgba(68, 104, 171, 0.18)',
  '& .MuiMenuItem-root': { color: '#10264A', fontWeight: 500, mx: 0.75, borderRadius: '10px' },
  '& .MuiMenuItem-root.Mui-selected': { bgcolor: 'rgba(23, 105, 232, 0.12)' },
  '& .MuiMenuItem-root:hover': { bgcolor: 'rgba(23, 105, 232, 0.08)' },
};

const glassButtonSx: SxProps<Theme> = {
  minHeight: 44,
  borderRadius: '999px',
  px: 2.25,
  textTransform: 'none',
  fontWeight: 650,
  color: '#1769E8',
  borderColor: 'rgba(255,255,255,0.9)',
  bgcolor: 'rgba(255,255,255,0.5)',
  backdropFilter: 'blur(14px)',
  boxShadow: '0 3px 10px rgba(63, 104, 174, 0.1)',
  transition: 'background-color 180ms ease, box-shadow 180ms ease, transform 180ms ease',
  '&:hover': {
    bgcolor: 'rgba(255,255,255,0.78)',
    borderColor: 'rgba(23, 105, 232, 0.35)',
    boxShadow: '0 8px 18px rgba(63, 104, 174, 0.16)',
    transform: 'translateY(-1px)',
  },
  '&.Mui-disabled': { color: '#8FA3C2', borderColor: 'rgba(255,255,255,0.7)', bgcolor: 'rgba(255,255,255,0.3)' },
};

const INDICATOR_CELL_STYLE = { fontWeight: 500, borderRight: '1px solid rgba(120, 150, 200, 0.28)' };

const YEAR_COLUMN_WIDTH = 104;
const FORECAST_DATE_LABEL = 'Дата заседания';
const FORECAST_GRID_MODULES = [RowAutoHeightModule];

const fitIndicatorColumn = ({ api, clientWidth }: GridSizeChangedEvent) => {
  if (!clientWidth) return;
  // Оставляем место для первого столбца с годом и вертикальной полосы прокрутки.
  const width = Math.max(56, Math.min(400, Math.round(clientWidth * 0.57), clientWidth - YEAR_COLUMN_WIDTH - 20));
  api.setColumnWidths([{ key: 'indicator', newWidth: width }]);
};

type ForecastSelection = { date: string };
type ForecastResult =
  | { selection: ForecastSelection; data: ForecastData }
  | { selection: ForecastSelection; error: string };

export const ForecastTable: React.FC = () => {
  const [datesResult, setDatesResult] = useState<{ dates: string[] } | { error: string } | null>(null);
  const [datesAttempt, setDatesAttempt] = useState(0);
  const [selection, setSelection] = useState<ForecastSelection | null>(null);
  const [forecastResult, setForecastResult] = useState<ForecastResult | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [failedDownload, setFailedDownload] = useState<ForecastSelection | null>(null);

  const availableDates = datesResult && 'dates' in datesResult ? datesResult.dates : [];
  const selectedDate = selection?.date ?? '';
  const currentForecast = forecastResult?.selection === selection ? forecastResult : null;
  const data = currentForecast && 'data' in currentForecast ? currentForecast.data : null;
  const datesError = datesResult && 'error' in datesResult ? datesResult.error : null;
  const forecastError = currentForecast && 'error' in currentForecast ? currentForecast.error : null;
  const isLoading = !datesResult || (selection !== null && !currentForecast);
  const hasDownloadError = failedDownload !== null && failedDownload === selection;

  useEffect(() => {
    let ignore = false;
    const loadDates = async () => {
      try {
        const dates = await fetchForecastDates();
        if (ignore) return;
        setDatesResult({ dates });
        setSelection(dates.length ? { date: dates[0] } : null);
      } catch (error) {
        if (ignore) return;
        console.error('Не удалось загрузить список дат прогнозов', error);
        setDatesResult({ error: 'Не удалось загрузить даты заседаний.' });
      }
    };
    void loadDates();
    return () => { ignore = true; };
  }, [datesAttempt]);

  useEffect(() => {
    if (!selection) return;

    let ignore = false;
    const loadData = async () => {
      try {
        const forecastData = await fetchForecastData(selection.date);
        if (ignore) return;
        if (forecastData.date !== selection.date) {
          throw new Error('Получен прогноз за другую дату');
        }
        setForecastResult({ selection, data: forecastData });
      } catch (error) {
        if (ignore) return;
        console.error('Не удалось загрузить данные прогноза', error);
        setForecastResult({ selection, error: 'Не удалось загрузить прогноз за выбранную дату.' });
      }
    };
    void loadData();
    return () => { ignore = true; };
  }, [selection]);

  const handleDownload = useCallback(async () => {
    if (!selection || !data || isDownloading) return;

    setIsDownloading(true);
    setFailedDownload(null);
    try {
      await downloadForecastJson([selection.date]);
    } catch (error) {
      console.error('Не удалось скачать прогноз', error);
      setFailedDownload(selection);
    } finally {
      setIsDownloading(false);
    }
  }, [selection, data, isDownloading]);

  const retryDates = () => {
    setDatesResult(null);
    setDatesAttempt((attempt) => attempt + 1);
  };

  // Формат даты в заголовке и списке заседаний.
  const formatDateDisplay = (dateStr: string): string => {
    const date = new Date(dateStr);
    const months = [
      'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
      'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
    ];
    return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()} года`;
  };

  // Столбцы основных параметров прогноза.
  const mainIndicatorsColumns = useMemo<ColDef[]>(() => {
    if (!data || !data.data.основные_показатели.length) return [];

    const indicators = data.data.основные_показатели;
    const years = [...new Set(indicators.map(ind => ind.год))].sort();

    const cols: ColDef[] = [
      {
        field: 'indicator',
        headerName: 'Показатель',
        initialWidth: 120,
        minWidth: 56,
        pinned: 'left',
        sortable: false,
        filter: false,
        wrapText: true,
        autoHeight: true,
        cellStyle: INDICATOR_CELL_STYLE,
        cellClass: 'forecast-indicator-cell',
        headerClass: 'ag-header-cell-center forecast-header forecast-indicator-header',
      },
    ];

    years.forEach(year => {
      cols.push({
        field: `year_${year}`,
        headerName: String(year),
        width: YEAR_COLUMN_WIDTH,
        sortable: false,
        filter: false,
        cellStyle: { textAlign: 'center' },
        cellClass: 'forecast-year-cell',
        headerClass: 'ag-header-cell-center forecast-header',
      });
    });

    return cols;
  }, [data]);

  // Строки основных параметров прогноза.
  const mainIndicatorsRows = useMemo(() => {
    if (!data || !data.data.основные_показатели.length) return [];

    const names = data.names.основные_показатели;
    const indicators = data.data.основные_показатели;
    const years = [...new Set(indicators.map(ind => ind.год))].sort();

    const rows: Record<string, string>[] = [];

    // Собираем показатели всех лет.
    const indicatorKeys = new Set<string>();
    indicators.forEach(ind => {
      Object.keys(ind).forEach(key => {
        if (key !== 'год') {
          indicatorKeys.add(key);
        }
      });
    });

    indicatorKeys.forEach(key => {
      if (!names[key]) return;

      const row: Record<string, string> = {
        indicator: names[key],
      };

      years.forEach(year => {
        const yearData = indicators.find(ind => ind.год === year);
        if (yearData && key in yearData) {
          const value = yearData[key];
          if (value && typeof value === 'object' && 'мин' in value && 'макс' in value) {
            const val = value as { мин: number; макс: number };
            if (val.мин === val.макс) {
              row[`year_${year}`] = formatNumber(val.мин, 1);
            } else {
              row[`year_${year}`] = `${formatNumber(val.мин, 1)}–${formatNumber(val.макс, 1)}`;
            }
          } else if (value !== null && value !== undefined) {
            row[`year_${year}`] = String(value);
          } else {
            row[`year_${year}`] = '-';
          }
        } else {
          row[`year_${year}`] = '-';
        }
      });

      rows.push(row);
    });

    return rows;
  }, [data]);

  // Столбцы показателей платёжного баланса.
  const balanceColumns = useMemo<ColDef[]>(() => {
    if (!data || !data.data.платёжный_баланс.length) return [];

    const indicators = data.data.платёжный_баланс;
    const years = [...new Set(indicators.map(ind => ind.год))].sort();

    const cols: ColDef[] = [
      {
        field: 'indicator',
        headerName: 'Показатель',
        initialWidth: 120,
        minWidth: 56,
        pinned: 'left',
        sortable: false,
        filter: false,
        wrapText: true,
        autoHeight: true,
        cellStyle: INDICATOR_CELL_STYLE,
        cellClass: 'forecast-indicator-cell',
        headerClass: 'ag-header-cell-center forecast-header forecast-indicator-header',
      },
    ];

    years.forEach(year => {
      cols.push({
        field: `year_${year}`,
        headerName: String(year),
        width: YEAR_COLUMN_WIDTH,
        sortable: false,
        filter: false,
        cellStyle: { textAlign: 'center' },
        cellClass: 'forecast-year-cell',
        headerClass: 'ag-header-cell-center forecast-header',
      });
    });

    return cols;
  }, [data]);

  // Строки показателей платёжного баланса.
  const balanceRows = useMemo(() => {
    if (!data || !data.data.платёжный_баланс.length) return [];

    const names = data.names.платёжный_баланс;
    const indicators = data.data.платёжный_баланс;
    const years = [...new Set(indicators.map(ind => ind.год))].sort();

    const rows: Record<string, string>[] = [];

    const indicatorKeys = new Set<string>();
    indicators.forEach(ind => {
      Object.keys(ind).forEach(key => {
        if (key !== 'год') {
          indicatorKeys.add(key);
        }
      });
    });

    indicatorKeys.forEach(key => {
      if (!names[key]) return;

      const row: Record<string, string> = {
        indicator: names[key],
      };

      years.forEach(year => {
        const yearData = indicators.find(ind => ind.год === year);
        if (yearData && key in yearData) {
          const value = yearData[key];
          if (value !== null && value !== undefined) {
            row[`year_${year}`] = formatNumber(value as number, 1);
          } else {
            row[`year_${year}`] = '-';
          }
        } else {
          row[`year_${year}`] = '-';
        }
      });

      rows.push(row);
    });

    return rows;
  }, [data]);

  const defaultColDef = useMemo<ColDef>(
    () => ({
      resizable: true,
      sortable: false,
      filter: false,
    }),
    []
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', gap: { xs: 1.5, md: 2 }, color: '#10264A' }}>
      {/* Выбор заседания и скачивание прогноза */}
      <Paper elevation={0} sx={{ ...glassPanelSx, px: { xs: 2, md: 3 }, py: { xs: 1.5, md: 2 } }}>
        <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
          <Box
            aria-hidden="true"
            sx={{
              flexShrink: 0,
              width: { xs: 42, md: 50 },
              height: { xs: 42, md: 50 },
              display: 'grid',
              placeItems: 'center',
              borderRadius: '14px',
              color: '#FFFFFF',
              background: `linear-gradient(145deg, ${ACCENT_COLOR}, ${ACCENT_COLOR}D9)`,
              boxShadow: `0 6px 14px ${ACCENT_COLOR}32`,
              '& svg': { fontSize: { xs: 24, md: 28 } },
            }}
          >
            <AssessmentIcon />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              component="h2"
              sx={{ fontSize: { xs: '1.15rem', md: '1.45rem' }, lineHeight: 1.2, fontWeight: 700, letterSpacing: '0.005em', color: '#10264A' }}
            >
              Среднесрочный прогноз Банка России
            </Typography>
            {data && (
              <Typography sx={{ mt: 0.35, fontSize: { xs: '0.82rem', md: '0.92rem' }, lineHeight: 1.4, color: '#587092' }}>
                Дата заседания: {formatDateDisplay(data.data.дата_заседания)}
              </Typography>
            )}
          </Box>
          <FormControl size="small" disabled={!availableDates.length} sx={{ width: 230, maxWidth: '100%', ml: { xs: 0, sm: 'auto' }, ...glassControlSx }}>
            <InputLabel id="forecast-date-select-label">{FORECAST_DATE_LABEL}</InputLabel>
            <Select
              labelId="forecast-date-select-label"
              value={selectedDate}
              onChange={(e) => setSelection({ date: e.target.value })}
              label={FORECAST_DATE_LABEL}
              MenuProps={{ PaperProps: { sx: glassMenuSx } }}
            >
              {availableDates.map(date => (
                <MenuItem key={date} value={date}>
                  {formatDateDisplay(date)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Stack alignItems="center">
            <Button
              variant="outlined"
              startIcon={<DownloadIcon />}
              onClick={handleDownload}
              disabled={!data || isDownloading}
              aria-describedby="forecast-download-format"
              sx={glassButtonSx}
            >
              {isDownloading ? 'Скачиваем прогноз…' : 'Скачать прогноз'}
            </Button>
            <Typography id="forecast-download-format" variant="caption" color="#3E5577">
              Файл .json
            </Typography>
          </Stack>
        </Stack>
        {hasDownloadError && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            Не удалось скачать прогноз. Попробуйте ещё раз.
          </Alert>
        )}
      </Paper>

      {datesError && <ErrorMessage message={datesError} onRetry={retryDates} />}
      {forecastError && <ErrorMessage message={forecastError} onRetry={() => setSelection({ date: selectedDate })} />}
      {isLoading && <LoadingSpinner />}
      {data && (
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', lg: 'row' }, gap: { xs: 1.5, md: 2.5 }, flexGrow: 1, minHeight: 0 }}>
          {/* Основные параметры прогноза */}
          <Card elevation={0} sx={{ ...glassPanelSx, flex: 1, display: 'flex', flexDirection: 'column', minHeight: { xs: 360, lg: 0 } }}>
            <CardContent sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, p: { xs: 1.5, md: 2.25 }, '&:last-child': { pb: { xs: 1.5, md: 2.25 } } }}>
              <Typography component="h3" sx={tableTitleSx}>
                Основные параметры прогноза
              </Typography>
              <Box sx={{ width: '100%', flex: 1, minHeight: 0, height: '100%' }}>
                <AgGridReact
                  modules={FORECAST_GRID_MODULES}
                  rowData={mainIndicatorsRows}
                  columnDefs={mainIndicatorsColumns}
                  defaultColDef={defaultColDef}
                  onGridSizeChanged={fitIndicatorColumn}
                  headerHeight={64}
                  animateRows={true}
                  domLayout="normal"
                  className="ag-theme-material forecast-table"
                  theme="legacy"
                />
              </Box>
            </CardContent>
          </Card>

          {/* Показатели платёжного баланса */}
          <Card elevation={0} sx={{ ...glassPanelSx, flex: 1, display: 'flex', flexDirection: 'column', minHeight: { xs: 360, lg: 0 } }}>
            <CardContent sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, p: { xs: 1.5, md: 2.25 }, '&:last-child': { pb: { xs: 1.5, md: 2.25 } } }}>
              <Typography component="h3" sx={tableTitleSx}>
                Показатели платёжного баланса
              </Typography>
              <Box sx={{ width: '100%', flex: 1, minHeight: 0, height: '100%' }}>
                <AgGridReact
                  modules={FORECAST_GRID_MODULES}
                  rowData={balanceRows}
                  columnDefs={balanceColumns}
                  defaultColDef={defaultColDef}
                  onGridSizeChanged={fitIndicatorColumn}
                  headerHeight={64}
                  animateRows={true}
                  domLayout="normal"
                  className="ag-theme-material forecast-table"
                  theme="legacy"
                />
              </Box>
            </CardContent>
          </Card>
        </Box>
      )}
      {!isLoading && !datesError && !forecastError && !data && (
        <EmptyState message="Доступных прогнозов пока нет" />
      )}
    </Box>
  );
};




