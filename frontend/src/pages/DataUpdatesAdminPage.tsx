import { useCallback, useEffect, useMemo, useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import {
  fetchDataUpdateRun,
  fetchDataUpdateStatuses,
  type DataUpdateRunDetail,
  type DataUpdateStatusItem,
  type DataUpdateStatusValue,
} from '../api/dataUpdates';
import {
  fetchUpdateSchedule,
  type UpdateScheduleItem,
  type UpdateScheduleState,
} from '../api/updateSchedule';
import { DATA_REFRESH_TASKS, type DataRefreshTaskDefinition } from '../config/dataRefreshTasks';
import { useAdminCapabilities } from '../contexts/adminCapabilitiesContext';
import { copyTextToClipboard } from '../utils/clipboard';

type StatusKind = DataUpdateStatusValue | 'unknown';
type AutomationKind = UpdateScheduleState | 'manual';
type DetailTone = 'warning' | 'error' | 'muted';

const STATUS_META: Record<StatusKind, { color: string; ring: string; textColor: string; label: string }> = {
  success: { color: '#2E7D32', ring: 'rgba(46,125,50,0.16)', textColor: '#1B5E20', label: 'Успешно' },
  error: { color: '#C62828', ring: 'rgba(198,40,40,0.16)', textColor: '#B42318', label: 'Ошибка' },
  running: { color: '#B26A00', ring: 'rgba(178,106,0,0.18)', textColor: '#8A5200', label: 'Выполняется' },
  unknown: { color: '#94A3B8', ring: 'rgba(148,163,184,0.18)', textColor: '#64748B', label: 'Нет данных' },
};

const AUTOMATION_META: Record<AutomationKind, { label: string; bgcolor: string; color: string }> = {
  scheduled: { label: 'По расписанию', bgcolor: '#EFFAF4', color: '#2E7D32' },
  paused: { label: 'Приостановлено', bgcolor: '#FFF7E8', color: '#8A5200' },
  disabled: { label: 'Отключено', bgcolor: '#FFF1F0', color: '#B42318' },
  not_installed: { label: 'Не установлено', bgcolor: '#FFF1F0', color: '#B42318' },
  unknown: { label: 'Статус неизвестен', bgcolor: '#F1F5F9', color: '#475569' },
  manual: { label: 'Только вручную', bgcolor: '#F1F5F9', color: '#475569' },
};

const DETAIL_COLORS: Record<DetailTone, string> = {
  warning: '#8A5200',
  error: '#B42318',
  muted: 'text.secondary',
};

const formatDateTime = (value?: string | null): string => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

const formatDuration = (durationMs?: number | null): string | null => {
  if (durationMs == null || durationMs < 0) return null;
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000));
  if (totalSeconds < 60) return `${totalSeconds} с`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return seconds ? `${minutes} мин ${seconds} с` : `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes ? `${hours} ч ${restMinutes} мин` : `${hours} ч`;
};

const formatCountdown = (target: string, now: number): string | null => {
  const diffMs = new Date(target).getTime() - now;
  if (Number.isNaN(diffMs)) return null;
  if (diffMs <= 0) return 'вот-вот';

  const totalMinutes = Math.ceil(diffMs / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  const parts: string[] = [];
  if (days) parts.push(`${days} д`);
  if (hours) parts.push(`${hours} ч`);
  if (!days && minutes) parts.push(`${minutes} мин`);
  return parts.length ? `через ${parts.join(' ')}` : 'менее минуты';
};

const triggerLabel = (trigger?: string | null): string | null => {
  if (trigger === 'manual') return 'вручную';
  if (trigger === 'scheduled') return 'по расписанию';
  return null;
};

const truncate = (value?: string | null, limit = 160): string | null => {
  if (!value) return null;
  return value.length > limit ? `${value.slice(0, limit)}…` : value;
};

const statusKind = (item?: DataUpdateStatusItem | null): StatusKind =>
  item?.status === 'success' || item?.status === 'error' || item?.status === 'running'
    ? item.status
    : 'unknown';

const automationKind = (item?: UpdateScheduleItem): AutomationKind => item?.state ?? 'manual';

const scheduleText = (item: UpdateScheduleItem): string =>
  item.schedule_human ?? item.schedule ?? 'Расписание не объявлено';

const statusDetails = (
  item?: DataUpdateStatusItem | null,
): { text: string; tone: DetailTone } => {
  const kind = statusKind(item);
  const duration = formatDuration(item?.duration_ms);
  if (!item?.status) {
    return { text: 'Обновление ещё не запускалось', tone: 'muted' };
  }
  if (kind === 'error') {
    return {
      text: truncate(item.error_message, 120) ?? (duration ? `Длительность: ${duration}` : 'Подробности в логе'),
      tone: 'error',
    };
  }
  if (kind === 'running') {
    return { text: truncate(item.progress) ?? 'Ожидание прогресса…', tone: 'muted' };
  }
  if (item.warning_message) {
    return { text: truncate(item.warning_message) ?? item.warning_message, tone: 'warning' };
  }
  return { text: duration ? `Длительность: ${duration}` : '', tone: 'muted' };
};

const stickyFirstCellSx = {
  position: 'sticky',
  left: 0,
  zIndex: 1,
  bgcolor: '#FFFFFF',
  borderRight: '1px solid rgba(26,66,118,0.08)',
} as const;

const stickyFirstHeadCellSx = {
  ...stickyFirstCellSx,
  zIndex: 3,
  bgcolor: '#F8FAFD',
} as const;

const DataUpdateRow: FC<{
  task: DataRefreshTaskDefinition;
  status?: DataUpdateStatusItem;
  schedule?: UpdateScheduleItem;
  now: number;
  onOpenLog: (task: DataRefreshTaskDefinition, runId: string) => void;
}> = ({ task, status, schedule, now, onOpenLog }) => {
  const kind = statusKind(status);
  const statusMeta = STATUS_META[kind];
  const automation = AUTOMATION_META[automationKind(schedule)];
  const details = statusDetails(status);
  const isRunning = kind === 'running';
  const hasLog = Boolean(status?.log_available && status?.run_id);
  const lastRunAt = status?.finished_at ?? status?.started_at ?? null;
  const trigger = triggerLabel(status?.trigger);
  const nextRun = schedule?.next_elapse ? formatDateTime(schedule.next_elapse) : null;
  const countdown = schedule?.next_elapse ? formatCountdown(schedule.next_elapse, now) : null;

  return (
    <TableRow
      hover
      sx={{ '&:last-of-type .MuiTableCell-root': { borderBottom: 0 }, '&:hover .data-update-sticky-col': { bgcolor: '#F6F9FE' } }}
    >
      <TableCell component="th" scope="row" className="data-update-sticky-col" sx={{ ...stickyFirstCellSx, py: 1.5 }}>
        <Stack direction="row" alignItems="flex-start" spacing={1.25}>
          <Box
            sx={{
              width: 11,
              height: 11,
              mt: 0.7,
              borderRadius: '50%',
              bgcolor: statusMeta.color,
              boxShadow: `0 0 0 4px ${statusMeta.ring}`,
              flexShrink: 0,
              animation: isRunning ? 'data-update-pulse 1.6s ease-in-out infinite' : 'none',
              '@keyframes data-update-pulse': {
                '0%, 100%': { opacity: 1, transform: 'scale(1)' },
                '50%': { opacity: 0.55, transform: 'scale(0.82)' },
              },
            }}
          />
          <Typography variant="body2" fontWeight={650} color="#1D3557" sx={{ lineHeight: 1.4 }}>
            {task.statusLabel}
          </Typography>
        </Stack>
      </TableCell>

      <TableCell sx={{ py: 1.5 }}>
        <Chip
          size="small"
          label={automation.label}
          sx={{ bgcolor: automation.bgcolor, color: automation.color, fontWeight: 650 }}
        />
      </TableCell>

      <TableCell sx={{ py: 1.5 }}>
        {schedule ? (
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" color="#1D3557" sx={{ lineHeight: 1.4 }}>
              {scheduleText(schedule)}
            </Typography>
            {schedule.schedule && (
              <Tooltip title={`${schedule.schedule} · ${schedule.timer_unit}`}>
                <Typography
                  variant="caption"
                  sx={{
                    display: 'block',
                    mt: 0.3,
                    maxWidth: 230,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                    color: 'rgba(71,85,105,0.8)',
                  }}
                >
                  {schedule.schedule} · {schedule.timer_unit}
                </Typography>
              </Tooltip>
            )}
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary">—</Typography>
        )}
      </TableCell>

      <TableCell sx={{ py: 1.5 }}>
        {!schedule ? (
          <Typography variant="body2" color="text.secondary">—</Typography>
        ) : nextRun ? (
          <>
            <Typography variant="body2" fontWeight={600} color="#1D3557" sx={{ lineHeight: 1.4 }}>
              {nextRun}
            </Typography>
            {countdown && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.3 }}>
                {countdown}
              </Typography>
            )}
          </>
        ) : (
          <Tooltip title="Время следующего запуска известно только при работающем systemd">
            <Typography variant="body2" color="text.secondary" sx={{ width: 'fit-content' }}>
              Неизвестно
            </Typography>
          </Tooltip>
        )}
      </TableCell>

      <TableCell sx={{ py: 1.5 }}>
        <Typography variant="body2" fontWeight={600} color="#1D3557" sx={{ lineHeight: 1.4 }}>
          {lastRunAt ? formatDateTime(lastRunAt) : 'Запусков ещё не было'}
        </Typography>
        {lastRunAt && trigger && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.3 }}>
            {trigger}
          </Typography>
        )}
      </TableCell>

      <TableCell sx={{ py: 1.5 }}>
        <Typography variant="body2" fontWeight={600} sx={{ color: statusMeta.textColor, lineHeight: 1.4 }}>
          {statusMeta.label}
        </Typography>
        {details.text && (
          <Typography
            variant="caption"
            color={DETAIL_COLORS[details.tone]}
            sx={{ display: 'block', mt: 0.3, maxWidth: 240 }}
          >
            {details.text}
          </Typography>
        )}
      </TableCell>

      <TableCell align="right" sx={{ py: 1.5 }}>
        {hasLog && kind === 'error' && (
          <Button
            size="small"
            variant="outlined"
            color="error"
            startIcon={<DescriptionOutlinedIcon fontSize="small" />}
            onClick={() => onOpenLog(task, status?.run_id as string)}
            sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}
          >
            Лог
          </Button>
        )}
        {hasLog && kind !== 'error' && (
          <Tooltip title={isRunning ? 'Открыть текущий лог обновления' : 'Открыть лог обновления'}>
            <IconButton
              size="small"
              aria-label={`Открыть лог: ${task.statusLabel}`}
              onClick={() => onOpenLog(task, status?.run_id as string)}
              sx={{ color: 'text.secondary' }}
            >
              <DescriptionOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {!hasLog && isRunning && (
          <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
            Ожидание прогресса…
          </Typography>
        )}
        {!hasLog && !isRunning && (
          <Typography variant="body2" color="text.secondary">—</Typography>
        )}
      </TableCell>
    </TableRow>
  );
};

export const DataUpdatesAdminPage: FC = () => {
  const navigate = useNavigate();
  const { refresh_data: canRefreshData, manage_settings: canManageSettings } = useAdminCapabilities();
  const isAdmin = canRefreshData || canManageSettings;

  const [statuses, setStatuses] = useState<Record<string, DataUpdateStatusItem>>({});
  const [statusesGeneratedAt, setStatusesGeneratedAt] = useState<string | null>(null);
  const [statusesLoading, setStatusesLoading] = useState(true);
  const [statusesError, setStatusesError] = useState<string | null>(null);

  const [schedule, setSchedule] = useState<Record<string, UpdateScheduleItem>>({});
  const [scheduleGeneratedAt, setScheduleGeneratedAt] = useState<string | null>(null);
  const [systemdAvailable, setSystemdAvailable] = useState<boolean | null>(null);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const [logOpen, setLogOpen] = useState(false);
  const [logTask, setLogTask] = useState<DataRefreshTaskDefinition | null>(null);
  const [logRun, setLogRun] = useState<DataUpdateRunDetail | null>(null);
  const [logLoading, setLogLoading] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const loadStatuses = useCallback(async (silent = false) => {
    if (!silent) {
      setStatusesLoading(true);
      setStatusesError(null);
    }
    try {
      const data = await fetchDataUpdateStatuses();
      const next: Record<string, DataUpdateStatusItem> = {};
      for (const item of data.items) {
        next[item.task_id] = item;
      }
      setStatuses(next);
      setStatusesGeneratedAt(data.generated_at);
    } catch (err) {
      if (!silent) {
        setStatusesError(err instanceof Error ? err.message : 'Не удалось загрузить историю обновлений');
      }
    } finally {
      if (!silent) {
        setStatusesLoading(false);
      }
    }
  }, []);

  const loadSchedule = useCallback(async (silent = false) => {
    if (!silent) {
      setScheduleLoading(true);
      setScheduleError(null);
    }
    try {
      const data = await fetchUpdateSchedule();
      const next: Record<string, UpdateScheduleItem> = {};
      for (const item of data.items) {
        next[item.task_id] = item;
      }
      setSchedule(next);
      setScheduleGeneratedAt(data.generated_at);
      setSystemdAvailable(data.systemd_available);
    } catch (err) {
      if (!silent) {
        setScheduleError(err instanceof Error ? err.message : 'Не удалось загрузить расписание обновлений');
      }
    } finally {
      if (!silent) {
        setScheduleLoading(false);
      }
    }
  }, []);

  const reloadAll = useCallback(() => {
    void loadStatuses();
    void loadSchedule();
  }, [loadSchedule, loadStatuses]);

  useEffect(() => {
    void loadStatuses();
    void loadSchedule();
  }, [loadSchedule, loadStatuses]);

  const counts = useMemo(() => {
    let success = 0;
    let warnings = 0;
    let failure = 0;
    let running = 0;
    let empty = 0;
    for (const task of DATA_REFRESH_TASKS) {
      const kind = statusKind(statuses[task.id]);
      if (kind === 'success') {
        success += 1;
        if (statuses[task.id]?.warning_message) warnings += 1;
      } else if (kind === 'error') failure += 1;
      else if (kind === 'running') running += 1;
      else empty += 1;
    }
    return { success, warnings, failure, running, empty };
  }, [statuses]);

  const automationCounts = useMemo(() => {
    const result = { scheduled: 0, manual: 0, paused: 0, problem: 0, unknown: 0 };
    for (const task of DATA_REFRESH_TASKS) {
      const item = schedule[task.id];
      if (!item) result.manual += 1;
      else if (item.state === 'scheduled') result.scheduled += 1;
      else if (item.state === 'paused') result.paused += 1;
      else if (item.state === 'disabled' || item.state === 'not_installed') result.problem += 1;
      else result.unknown += 1;
    }
    return result;
  }, [schedule]);

  const hasAnyRun = useMemo(
    () => DATA_REFRESH_TASKS.some((task) => Boolean(statuses[task.id]?.status)),
    [statuses],
  );

  useEffect(() => {
    if (counts.running === 0) {
      return;
    }
    const intervalId = window.setInterval(() => {
      void loadStatuses(true);
    }, 10_000);
    return () => window.clearInterval(intervalId);
  }, [counts.running, loadStatuses]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void loadSchedule(true);
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [loadSchedule]);

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const checkedText = useMemo(() => {
    const parts: string[] = [];
    if (statusesGeneratedAt) parts.push(`статусы: ${formatDateTime(statusesGeneratedAt)}`);
    if (scheduleGeneratedAt) parts.push(`расписание: ${formatDateTime(scheduleGeneratedAt)}`);
    return parts.join(' · ');
  }, [scheduleGeneratedAt, statusesGeneratedAt]);

  const openLog = useCallback(async (task: DataRefreshTaskDefinition, runId: string) => {
    setLogTask(task);
    setLogOpen(true);
    setLogRun(null);
    setLogError(null);
    setCopyState('idle');
    setLogLoading(true);
    try {
      setLogRun(await fetchDataUpdateRun(runId));
    } catch (err) {
      setLogError(err instanceof Error ? err.message : 'Не удалось загрузить лог обновления');
    } finally {
      setLogLoading(false);
    }
  }, []);

  const closeLog = useCallback(() => {
    setLogOpen(false);
    setLogRun(null);
    setLogError(null);
    setCopyState('idle');
  }, []);

  const downloadLog = useCallback(() => {
    if (!logRun?.log) return;
    const blob = new Blob([logRun.log], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `data-update-${logRun.task_id}-${logRun.run_id ?? 'log'}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [logRun]);

  const copyLog = useCallback(async () => {
    if (!logRun?.log) return;
    const copied = await copyTextToClipboard(logRun.log);
    if (copied) {
      setCopyState('copied');
      window.setTimeout(() => setCopyState('idle'), 1800);
      return;
    }
    setCopyState('failed');
  }, [logRun]);

  if (!isAdmin) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', bgcolor: '#F4F7FD', p: 3 }}>
        <Paper variant="outlined" sx={{ width: '100%', maxWidth: 440, p: 4, borderRadius: 3, textAlign: 'center' }}>
          <Typography variant="h5" component="h1" fontWeight={700} color="#17345B">Доступ ограничен</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 3 }}>
            Результаты обновлений доступны только администратору.
          </Typography>
          <Button variant="contained" onClick={() => navigate('/admin')} sx={{ textTransform: 'none' }}>
            В админ-панель
          </Button>
        </Paper>
      </Box>
    );
  }

  const isRefreshing = statusesLoading || scheduleLoading;

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#F4F7FD', py: { xs: 1.5, md: 3 }, px: { xs: 1, md: 2.5 } }}>
      <Container maxWidth="xl" disableGutters>
        <Paper elevation={0} sx={{ p: { xs: 2, md: 2.5 }, mb: 2, borderRadius: 3, border: '1px solid rgba(26,66,118,0.1)' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'stretch', sm: 'center' }} justifyContent="space-between" gap={1.5}>
            <Box>
              <Typography variant="h4" component="h1" fontWeight={750} color="#17345B" sx={{ fontSize: { xs: '1.55rem', md: '2rem' } }}>
                Статусы и расписание обновлений
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
                Статус последнего запуска, автоматизация и график по каждому источнику данных.
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} sx={{ alignSelf: { xs: 'flex-start', sm: 'auto' } }}>
              <Button
                variant="outlined"
                startIcon={<ArrowBackRoundedIcon />}
                onClick={() => navigate('/admin')}
                sx={{ textTransform: 'none' }}
              >
                Админ-панель
              </Button>
              <Button
                variant="contained"
                startIcon={<RefreshRoundedIcon />}
                onClick={reloadAll}
                disabled={isRefreshing}
                sx={{ textTransform: 'none' }}
              >
                Обновить
              </Button>
            </Stack>
          </Stack>

          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 2 }}>
            <Chip size="small" label={`Успешно: ${counts.success}`} sx={{ bgcolor: '#EFFAF4', color: '#2E7D32', fontWeight: 650 }} />
            {counts.warnings > 0 && (
              <Chip size="small" label={`С замечаниями: ${counts.warnings}`} sx={{ bgcolor: '#FFF7E8', color: '#8A5200', fontWeight: 650 }} />
            )}
            <Chip size="small" label={`С ошибкой: ${counts.failure}`} sx={{ bgcolor: '#FFF1F0', color: '#B42318', fontWeight: 650 }} />
            {counts.running > 0 && (
              <Chip size="small" label={`Выполняется: ${counts.running}`} sx={{ bgcolor: '#FFF7E8', color: '#8A5200', fontWeight: 650 }} />
            )}
            <Chip size="small" label={`Нет данных: ${counts.empty}`} sx={{ bgcolor: '#F1F5F9', color: '#475569', fontWeight: 650 }} />
            {checkedText && (
              <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center', ml: { sm: 'auto' } }}>
                Проверено: {checkedText}
              </Typography>
            )}
          </Stack>

          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1 }}>
            <Chip size="small" label={`Автоматически: ${automationCounts.scheduled}`} sx={{ bgcolor: '#EFFAF4', color: '#2E7D32', fontWeight: 650 }} />
            {automationCounts.manual > 0 && (
              <Chip size="small" label={`Только вручную: ${automationCounts.manual}`} sx={{ bgcolor: '#F1F5F9', color: '#475569', fontWeight: 650 }} />
            )}
            {automationCounts.paused > 0 && (
              <Chip size="small" label={`Приостановлено: ${automationCounts.paused}`} sx={{ bgcolor: '#FFF7E8', color: '#8A5200', fontWeight: 650 }} />
            )}
            {automationCounts.problem > 0 && (
              <Chip size="small" label={`Отключено или не установлено: ${automationCounts.problem}`} sx={{ bgcolor: '#FFF1F0', color: '#B42318', fontWeight: 650 }} />
            )}
            {automationCounts.unknown > 0 && (
              <Chip size="small" label={`Состояние неизвестно: ${automationCounts.unknown}`} sx={{ bgcolor: '#F1F5F9', color: '#475569', fontWeight: 650 }} />
            )}
          </Stack>
        </Paper>

        {statusesError && (
          <Alert
            severity="error"
            action={<Button color="inherit" size="small" onClick={() => void loadStatuses()}>Повторить</Button>}
            sx={{ mb: 2, borderRadius: 2 }}
          >
            {statusesError}
          </Alert>
        )}

        {scheduleError && (
          <Alert
            severity="warning"
            action={<Button color="inherit" size="small" onClick={() => void loadSchedule()}>Повторить</Button>}
            sx={{ mb: 2, borderRadius: 2 }}
          >
            {scheduleError}. Колонки автоматизации и расписания временно недоступны.
          </Alert>
        )}

        {systemdAvailable === false && !scheduleError && (
          <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>
            systemd недоступен, поэтому показано объявленное расписание из файлов проекта.
            Время следующего запуска можно увидеть только на сервере с systemd.
          </Alert>
        )}

        {!hasAnyRun && !statusesLoading && !statusesError && (
          <Alert severity="info" sx={{ mb: 2, borderRadius: 2 }}>
            История ведётся с момента включения журнала. После первого обновления здесь появятся статус, время и лог.
          </Alert>
        )}

        <TableContainer
          component={Paper}
          variant="outlined"
          sx={{
            borderRadius: 3,
            borderColor: 'rgba(26,66,118,0.12)',
            maxHeight: { xs: 'calc(100vh - 260px)', md: 'calc(100vh - 240px)' },
            overflow: 'auto',
          }}
        >
          {statusesLoading && !hasAnyRun ? (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 7 }}>
              <CircularProgress size={30} />
            </Box>
          ) : (
            <Table stickyHeader aria-label="Статусы и расписание обновлений" sx={{ minWidth: 1080 }}>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ ...stickyFirstHeadCellSx, fontWeight: 700, color: '#17345B', width: 220 }}>
                    Сервис
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#17345B', width: 170 }}>Автоматизация</TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#17345B', width: 240 }}>Расписание</TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#17345B', width: 180 }}>Следующий запуск</TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#17345B', width: 180 }}>Последний запуск</TableCell>
                  <TableCell sx={{ fontWeight: 700, color: '#17345B', width: 250 }}>Статус</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, color: '#17345B', width: 100 }}>Лог</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {DATA_REFRESH_TASKS.map((task) => (
                  <DataUpdateRow
                    key={task.id}
                    task={task}
                    status={statuses[task.id]}
                    schedule={schedule[task.id]}
                    now={now}
                    onOpenLog={openLog}
                  />
                ))}
              </TableBody>
            </Table>
          )}
        </TableContainer>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5, px: 0.5 }}>
          Пункты без таймера запускаются только вручную; автоматические обновления по расписанию также учитываются в статусах.
        </Typography>
      </Container>

      <Dialog open={logOpen} onClose={closeLog} maxWidth="md" fullWidth scroll="paper">
        <DialogTitle sx={{ pr: 6 }}>
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
            <Typography component="span" variant="h6" fontWeight={700} color="#17345B">
              {logTask?.statusLabel ?? 'Лог обновления'}
            </Typography>
            {logRun && (
              <Chip
                size="small"
                label={STATUS_META[statusKind(logRun)].label}
                sx={{
                  bgcolor: STATUS_META[statusKind(logRun)].ring,
                  color: STATUS_META[statusKind(logRun)].textColor,
                  fontWeight: 650,
                }}
              />
            )}
          </Stack>
          {logRun && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              {logRun.finished_at
                ? `Обновлено: ${formatDateTime(logRun.finished_at)}`
                : logRun.started_at
                  ? `Запущено: ${formatDateTime(logRun.started_at)}`
                  : 'Время запуска неизвестно'}
              {logRun.trigger ? ` · ${triggerLabel(logRun.trigger)}` : ''}
              {formatDuration(logRun.duration_ms) ? ` · ${formatDuration(logRun.duration_ms)}` : ''}
            </Typography>
          )}
        </DialogTitle>
        <DialogContent dividers>
          {copyState === 'failed' && (
            <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>
              Браузер не разрешил доступ к буферу обмена. Выделите текст лога вручную и нажмите Ctrl+C.
            </Alert>
          )}
          {logLoading && (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 5 }}>
              <CircularProgress size={28} />
            </Box>
          )}
          {!logLoading && logError && (
            <Alert severity="error" sx={{ borderRadius: 2 }}>{logError}</Alert>
          )}
          {!logLoading && !logError && logRun?.error_message && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>
              {logRun.error_message}
            </Alert>
          )}
          {!logLoading && !logError && logRun?.warning_message && (
            <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>
              {logRun.warning_message}
            </Alert>
          )}
          {!logLoading && !logError && logRun?.log && (
            <Box
              component="pre"
              sx={{
                m: 0,
                p: 2,
                borderRadius: 2,
                bgcolor: '#101828',
                color: '#D7E3F4',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                fontSize: '0.78rem',
                lineHeight: 1.55,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                maxHeight: '55vh',
                overflow: 'auto',
              }}
            >
              {logRun.log}
            </Box>
          )}
          {!logLoading && !logError && !logRun?.log && (
            <Alert severity="info" sx={{ borderRadius: 2 }}>
              Лог для этого запуска недоступен.
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button
            onClick={downloadLog}
            disabled={!logRun?.log}
            startIcon={<DownloadRoundedIcon />}
            sx={{ textTransform: 'none' }}
          >
            Скачать .txt
          </Button>
          <Button
            onClick={() => void copyLog()}
            disabled={!logRun?.log}
            startIcon={copyState === 'copied' ? <CheckRoundedIcon /> : <ContentCopyRoundedIcon />}
            sx={{ textTransform: 'none' }}
          >
            {copyState === 'copied' ? 'Скопировано' : 'Копировать'}
          </Button>
          <Button onClick={closeLog} sx={{ textTransform: 'none' }}>Закрыть</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
