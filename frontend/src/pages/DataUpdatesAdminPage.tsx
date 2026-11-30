import { useCallback, useEffect, useMemo, useRef, useState, type FC, type ReactNode } from 'react';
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
  Divider,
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
type AutomationKind = UpdateScheduleState | 'manual' | 'loading' | 'unavailable';
type ScheduleAvailability = 'available' | 'loading' | 'unavailable';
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
  loading: { label: 'Загрузка расписания…', bgcolor: '#F1F5F9', color: '#475569' },
  unavailable: { label: 'Расписание недоступно', bgcolor: '#F1F5F9', color: '#475569' },
};

const REFRESH_INTERVAL_MS = 10_000;

const DETAIL_COLORS: Record<DetailTone, string> = {
  warning: '#8A5200',
  error: '#B42318',
  muted: '#475569',
};

const MUTED_TEXT = '#475569';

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

const automationKind = (availability: ScheduleAvailability, item?: UpdateScheduleItem): AutomationKind =>
  availability === 'available' ? item?.state ?? 'manual' : availability;

const scheduleText = (item: UpdateScheduleItem): string =>
  item.schedule_human ?? item.schedule ?? 'Расписание не объявлено';

type NextRunDisplay = { text: string; hint?: string; muted?: boolean };

const nextRunDisplay = (item: UpdateScheduleItem | undefined, now: number): NextRunDisplay | null => {
  if (!item) return null;
  if (item.state === 'paused') return { text: 'Приостановлено', muted: true };
  if (item.state === 'disabled') return { text: 'Отключено', muted: true };
  if (item.state === 'not_installed') return { text: 'Таймер не установлен', muted: true };
  if (item.next_elapse) {
    return { text: formatDateTime(item.next_elapse), hint: formatCountdown(item.next_elapse, now) ?? undefined };
  }
  return {
    text: 'Неизвестно',
    hint: 'Время следующего запуска известно только при работающем systemd',
    muted: true,
  };
};

const scheduleNote = (item: UpdateScheduleItem): string | null => {
  if (item.state === 'not_installed') return 'объявлено в файлах проекта, таймер не установлен';
  if (item.state === 'disabled') return 'объявлено в файлах проекта, таймер отключён';
  if (item.state === 'paused') return 'объявленное расписание приостановлено';
  return null;
};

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
  scheduleAvailability: ScheduleAvailability;
  now: number;
  onOpenLog: (task: DataRefreshTaskDefinition, runId: string) => void;
}> = ({ task, status, schedule, scheduleAvailability, now, onOpenLog }) => {
  const kind = statusKind(status);
  const statusMeta = STATUS_META[kind];
  const automation = AUTOMATION_META[automationKind(scheduleAvailability, schedule)];
  const details = statusDetails(status);
  const isRunning = kind === 'running';
  const hasLog = Boolean(status?.log_available && status?.run_id);
  const lastRunAt = status?.finished_at ?? status?.started_at ?? null;
  const trigger = triggerLabel(status?.trigger);
  const nextInfo = nextRunDisplay(schedule, now);
  const schedNote = schedule ? scheduleNote(schedule) : null;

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
                    maxWidth: '100%',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                    color: MUTED_TEXT,
                  }}
                >
                  {schedule.schedule} · {schedule.timer_unit}
                </Typography>
              </Tooltip>
            )}
            {schedNote && (
              <Typography variant="caption" sx={{ display: 'block', mt: 0.3, color: MUTED_TEXT }}>
                {schedNote}
              </Typography>
            )}
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary">—</Typography>
        )}
      </TableCell>

      <TableCell sx={{ py: 1.5 }}>
        {!nextInfo ? (
          <Typography variant="body2" color="text.secondary">—</Typography>
        ) : nextInfo.text === 'Неизвестно' ? (
          <Tooltip title={nextInfo.hint}>
            <Typography variant="body2" color="text.secondary" sx={{ width: 'fit-content' }}>
              {nextInfo.text}
            </Typography>
          </Tooltip>
        ) : (
          <>
            <Typography
              variant="body2"
              fontWeight={nextInfo.muted ? 500 : 600}
              color={nextInfo.muted ? 'text.secondary' : '#1D3557'}
              sx={{ lineHeight: 1.4 }}
            >
              {nextInfo.text}
            </Typography>
            {nextInfo.hint && (
              <Typography variant="caption" sx={{ display: 'block', mt: 0.3, color: MUTED_TEXT }}>
                {nextInfo.hint}
              </Typography>
            )}
          </>
        )}
      </TableCell>

      <TableCell sx={{ py: 1.5 }}>
        <Typography variant="body2" fontWeight={600} color="#1D3557" sx={{ lineHeight: 1.4 }}>
          {lastRunAt ? formatDateTime(lastRunAt) : 'Запусков ещё не было'}
        </Typography>
        {lastRunAt && trigger && (
          <Typography variant="caption" sx={{ display: 'block', mt: 0.3, color: MUTED_TEXT }}>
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
            variant="outlined"
            color="error"
            startIcon={<DescriptionOutlinedIcon fontSize="small" />}
            onClick={() => onOpenLog(task, status?.run_id as string)}
            sx={{ textTransform: 'none', whiteSpace: 'nowrap', minHeight: 44 }}
          >
            Лог
          </Button>
        )}
        {hasLog && kind !== 'error' && (
          <Tooltip title={isRunning ? 'Открыть текущий лог обновления' : 'Открыть лог обновления'}>
            <IconButton
              aria-label={`Открыть лог: ${task.statusLabel}`}
              onClick={() => onOpenLog(task, status?.run_id as string)}
              sx={{ color: MUTED_TEXT, width: 44, height: 44 }}
            >
              <DescriptionOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {!hasLog && isRunning && (
          <Typography variant="caption" sx={{ whiteSpace: 'nowrap', color: MUTED_TEXT }}>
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

const CardField: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <Box>
    <Typography variant="caption" sx={{ display: 'block', color: '#64748B' }}>
      {label}
    </Typography>
    <Box sx={{ mt: 0.25 }}>{children}</Box>
  </Box>
);

const DataUpdateCard: FC<{
  task: DataRefreshTaskDefinition;
  status?: DataUpdateStatusItem;
  schedule?: UpdateScheduleItem;
  scheduleAvailability: ScheduleAvailability;
  now: number;
  onOpenLog: (task: DataRefreshTaskDefinition, runId: string) => void;
}> = ({ task, status, schedule, scheduleAvailability, now, onOpenLog }) => {
  const kind = statusKind(status);
  const statusMeta = STATUS_META[kind];
  const automation = AUTOMATION_META[automationKind(scheduleAvailability, schedule)];
  const details = statusDetails(status);
  const isRunning = kind === 'running';
  const hasLog = Boolean(status?.log_available && status?.run_id);
  const lastRunAt = status?.finished_at ?? status?.started_at ?? null;
  const trigger = triggerLabel(status?.trigger);
  const nextInfo = nextRunDisplay(schedule, now);
  const schedNote = schedule ? scheduleNote(schedule) : null;

  return (
    <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2, borderColor: 'rgba(26,66,118,0.12)' }}>
      <Stack direction="row" alignItems="flex-start" spacing={1.25}>
        <Box
          sx={{
            width: 11,
            height: 11,
            mt: 0.75,
            borderRadius: '50%',
            bgcolor: statusMeta.color,
            boxShadow: `0 0 0 4px ${statusMeta.ring}`,
            flexShrink: 0,
            animation: isRunning ? 'data-update-card-pulse 1.6s ease-in-out infinite' : 'none',
            '@keyframes data-update-card-pulse': {
              '0%, 100%': { opacity: 1, transform: 'scale(1)' },
              '50%': { opacity: 0.55, transform: 'scale(0.82)' },
            },
          }}
        />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2" fontWeight={700} color="#1D3557" sx={{ lineHeight: 1.35 }}>
            {task.statusLabel}
          </Typography>
          <Chip
            size="small"
            label={automation.label}
            sx={{ mt: 0.75, bgcolor: automation.bgcolor, color: automation.color, fontWeight: 650 }}
          />
          <Stack spacing={1} sx={{ mt: 1.25 }}>
            <CardField label="Расписание">
              {schedule ? (
                <>
                  <Typography variant="body2" color="#1D3557" sx={{ lineHeight: 1.4 }}>
                    {scheduleText(schedule)}
                  </Typography>
                  {schedule.schedule && (
                    <Typography
                      variant="caption"
                      sx={{
                        display: 'block',
                        mt: 0.3,
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                        color: MUTED_TEXT,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {schedule.schedule} · {schedule.timer_unit}
                    </Typography>
                  )}
                  {schedNote && (
                    <Typography variant="caption" sx={{ display: 'block', mt: 0.3, color: MUTED_TEXT }}>
                      {schedNote}
                    </Typography>
                  )}
                </>
              ) : (
                <Typography variant="body2" color="text.secondary">—</Typography>
              )}
            </CardField>

            <CardField label="Следующий запуск">
              {!nextInfo ? (
                <Typography variant="body2" color="text.secondary">—</Typography>
              ) : nextInfo.text === 'Неизвестно' ? (
                <Tooltip title={nextInfo.hint}>
                  <Typography variant="body2" color="text.secondary" sx={{ width: 'fit-content' }}>
                    {nextInfo.text}
                  </Typography>
                </Tooltip>
              ) : (
                <>
                  <Typography
                    variant="body2"
                    fontWeight={nextInfo.muted ? 500 : 600}
                    color={nextInfo.muted ? 'text.secondary' : '#1D3557'}
                    sx={{ lineHeight: 1.4 }}
                  >
                    {nextInfo.text}
                  </Typography>
                  {nextInfo.hint && (
                    <Typography variant="caption" sx={{ display: 'block', mt: 0.3, color: MUTED_TEXT }}>
                      {nextInfo.hint}
                    </Typography>
                  )}
                </>
              )}
            </CardField>

            <CardField label="Последний запуск">
              <Typography variant="body2" fontWeight={600} color="#1D3557" sx={{ lineHeight: 1.4 }}>
                {lastRunAt ? formatDateTime(lastRunAt) : 'Запусков ещё не было'}
              </Typography>
              {lastRunAt && trigger && (
                <Typography variant="caption" sx={{ display: 'block', mt: 0.3, color: MUTED_TEXT }}>
                  {trigger}
                </Typography>
              )}
            </CardField>

            <CardField label="Статус">
              <Typography variant="body2" fontWeight={600} sx={{ color: statusMeta.textColor, lineHeight: 1.4 }}>
                {statusMeta.label}
              </Typography>
              {details.text && (
                <Typography variant="caption" sx={{ display: 'block', mt: 0.3, color: DETAIL_COLORS[details.tone] }}>
                  {details.text}
                </Typography>
              )}
            </CardField>
          </Stack>
        </Box>
        <Box sx={{ flexShrink: 0 }}>
          {hasLog && kind === 'error' && (
            <Button
              variant="outlined"
              color="error"
              startIcon={<DescriptionOutlinedIcon fontSize="small" />}
              onClick={() => onOpenLog(task, status?.run_id as string)}
              sx={{ textTransform: 'none', whiteSpace: 'nowrap', minHeight: 44 }}
            >
              Лог
            </Button>
          )}
          {hasLog && kind !== 'error' && (
            <Tooltip title={isRunning ? 'Открыть текущий лог обновления' : 'Открыть лог обновления'}>
              <IconButton
                aria-label={`Открыть лог: ${task.statusLabel}`}
                onClick={() => onOpenLog(task, status?.run_id as string)}
                sx={{ color: MUTED_TEXT, width: 44, height: 44 }}
              >
                <DescriptionOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      </Stack>
    </Paper>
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
  const scheduleRequest = useRef(0);
  const [now, setNow] = useState(() => Date.now());

  const [logTarget, setLogTarget] = useState<{ task: DataRefreshTaskDefinition; runId: string } | null>(null);
  const [logRun, setLogRun] = useState<DataUpdateRunDetail | null>(null);
  const [logLoading, setLogLoading] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const [logCheckedAt, setLogCheckedAt] = useState<string | null>(null);
  const [logRetry, setLogRetry] = useState(0);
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
    const request = ++scheduleRequest.current;
    if (!silent) {
      setScheduleLoading(true);
    }
    try {
      const data = await fetchUpdateSchedule();
      if (request !== scheduleRequest.current) return;
      const next: Record<string, UpdateScheduleItem> = {};
      for (const item of data.items) {
        next[item.task_id] = item;
      }
      setSchedule(next);
      setScheduleGeneratedAt(data.generated_at);
      setSystemdAvailable(data.systemd_available);
      setScheduleError(null);
    } catch (err) {
      if (request === scheduleRequest.current) {
        setScheduleError(err instanceof Error ? err.message : 'Не удалось загрузить расписание обновлений');
      }
    } finally {
      if (request === scheduleRequest.current) {
        setScheduleLoading(false);
      }
    }
  }, []);

  const reloadAll = useCallback(() => {
    void loadStatuses();
    void loadSchedule();
  }, [loadSchedule, loadStatuses]);

  useEffect(() => {
    if (!isAdmin) return;
    void loadStatuses();
    void loadSchedule();
  }, [isAdmin, loadSchedule, loadStatuses]);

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
    if (!isAdmin || counts.running === 0) {
      return;
    }
    const intervalId = window.setInterval(() => {
      void loadStatuses(true);
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [counts.running, isAdmin, loadStatuses]);

  useEffect(() => {
    if (!isAdmin) return;
    const intervalId = window.setInterval(() => {
      void loadSchedule(true);
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [isAdmin, loadSchedule]);

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const checkedAt = useMemo(() => {
    const values = [statusesGeneratedAt, scheduleGeneratedAt].filter((value): value is string => Boolean(value));
    if (!values.length) return null;
    return values.reduce((latest, current) =>
      new Date(current).getTime() > new Date(latest).getTime() ? current : latest,
    );
  }, [scheduleGeneratedAt, statusesGeneratedAt]);

  const checkedDetails = useMemo(() => {
    const parts: string[] = [];
    if (statusesGeneratedAt) parts.push(`статусы: ${formatDateTime(statusesGeneratedAt)}`);
    if (scheduleGeneratedAt) parts.push(`расписание: ${formatDateTime(scheduleGeneratedAt)}`);
    return parts.join(' · ');
  }, [scheduleGeneratedAt, statusesGeneratedAt]);

  const openLog = useCallback((task: DataRefreshTaskDefinition, runId: string) => {
    setLogTarget({ task, runId });
    setLogRun(null);
    setLogError(null);
    setLogCheckedAt(null);
    setCopyState('idle');
    setLogLoading(true);
  }, []);

  useEffect(() => {
    if (!isAdmin || !logTarget) return;
    const { runId } = logTarget;
    let active = true;
    let timer: number | undefined;
    let running = false;

    const loadLog = async () => {
      try {
        const run = await fetchDataUpdateRun(runId);
        if (!active) return;
        running = run.status === 'running';
        setLogRun(run);
        setLogCheckedAt(new Date().toISOString());
        setLogError(null);
      } catch (err) {
        if (!active) return;
        setLogError(err instanceof Error ? err.message : 'Не удалось загрузить лог обновления');
      } finally {
        if (active) {
          setLogLoading(false);
          if (running) timer = window.setTimeout(() => void loadLog(), REFRESH_INTERVAL_MS);
        }
      }
    };

    void loadLog();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isAdmin, logRetry, logTarget]);

  const closeLog = useCallback(() => {
    setLogTarget(null);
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
  const scheduleAvailability: ScheduleAvailability = scheduleGeneratedAt
    ? 'available'
    : scheduleLoading ? 'loading' : 'unavailable';

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#F4F7FD', py: { xs: 1.5, md: 3 }, px: { xs: 1, md: 2.5 } }}>
      <Container maxWidth="xl" disableGutters>
        <Paper elevation={0} sx={{ p: { xs: 2, md: 2.5 }, mb: 2, borderRadius: 3, border: '1px solid rgba(26,66,118,0.1)' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'stretch', sm: 'center' }} justifyContent="space-between" gap={1.5}>
            <Box>
              <Typography variant="h4" component="h1" fontWeight={750} color="#17345B" sx={{ fontSize: { xs: '1.55rem', md: '2rem' } }}>
                Статусы и расписание обновлений
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.4, color: MUTED_TEXT }}>
                Статус последнего запуска, автоматизация и график по каждому источнику данных.
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} sx={{ alignSelf: { xs: 'flex-start', sm: 'auto' } }}>
              <Button
                variant="outlined"
                startIcon={<ArrowBackRoundedIcon />}
                onClick={() => navigate('/admin')}
                sx={{ textTransform: 'none', minHeight: 44 }}
              >
                Админ-панель
              </Button>
              <Button
                variant="contained"
                startIcon={<RefreshRoundedIcon />}
                onClick={reloadAll}
                disabled={isRefreshing}
                sx={{ textTransform: 'none', minHeight: 44 }}
              >
                Обновить
              </Button>
            </Stack>
          </Stack>

          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 2 }}>
            <Chip size="small" label={`Успешно: ${counts.success}`} sx={{ bgcolor: '#EFFAF4', color: '#2E7D32', fontWeight: 650 }} />
            {counts.warnings > 0 && (
              <Chip size="small" label={`С замечаниями: ${counts.warnings}`} sx={{ bgcolor: '#FFF7E8', color: '#8A5200', fontWeight: 650 }} />
            )}
            <Chip size="small" label={`С ошибкой: ${counts.failure}`} sx={{ bgcolor: '#FFF1F0', color: '#B42318', fontWeight: 650 }} />
            {counts.running > 0 && (
              <Chip size="small" label={`Выполняется: ${counts.running}`} sx={{ bgcolor: '#FFF7E8', color: '#8A5200', fontWeight: 650 }} />
            )}
            <Chip size="small" label={`Нет данных: ${counts.empty}`} sx={{ bgcolor: '#F1F5F9', color: '#475569', fontWeight: 650 }} />
            <Divider orientation="vertical" flexItem sx={{ mx: 0.5, display: { xs: 'none', sm: 'block' } }} />
            {scheduleAvailability !== 'available' && (
              <Chip size="small" variant="outlined" label={AUTOMATION_META[scheduleAvailability].label} />
            )}
            {scheduleAvailability === 'available' && (
              <>
                <Chip
                  size="small"
                  variant="outlined"
                  label={`Автоматически: ${automationCounts.scheduled}`}
                  sx={{ borderColor: 'rgba(46,125,50,0.45)', color: '#2E7D32', fontWeight: 650 }}
                />
                {automationCounts.manual > 0 && (
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`Только вручную: ${automationCounts.manual}`}
                    sx={{ borderColor: 'rgba(71,85,105,0.35)', color: '#475569', fontWeight: 650 }}
                  />
                )}
                {automationCounts.paused > 0 && (
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`Приостановлено: ${automationCounts.paused}`}
                    sx={{ borderColor: 'rgba(138,82,0,0.4)', color: '#8A5200', fontWeight: 650 }}
                  />
                )}
                {automationCounts.problem > 0 && (
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`Отключено или не установлено: ${automationCounts.problem}`}
                    sx={{ borderColor: 'rgba(180,35,24,0.4)', color: '#B42318', fontWeight: 650 }}
                  />
                )}
                {automationCounts.unknown > 0 && (
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`Состояние неизвестно: ${automationCounts.unknown}`}
                    sx={{ borderColor: 'rgba(71,85,105,0.35)', color: '#475569', fontWeight: 650 }}
                  />
                )}
              </>
            )}
            {checkedAt && (
              <Tooltip title={checkedDetails}>
                <Typography variant="caption" sx={{ alignSelf: 'center', ml: { sm: 'auto' }, color: MUTED_TEXT }}>
                  Проверено: {formatDateTime(checkedAt)}
                </Typography>
              </Tooltip>
            )}
          </Stack>
        </Paper>

        {statusesError && (
          <Alert
            severity="error"
            action={<Button color="inherit" size="small" onClick={() => void loadStatuses()} sx={{ minHeight: 44 }}>Повторить</Button>}
            sx={{ mb: 2, borderRadius: 2 }}
          >
            {statusesError}
          </Alert>
        )}

        {scheduleError && (
          <Alert
            severity="warning"
            action={<Button color="inherit" size="small" disabled={scheduleLoading} onClick={() => void loadSchedule()} sx={{ minHeight: 44 }}>Повторить</Button>}
            sx={{ mb: 2, borderRadius: 2 }}
          >
            <Box>{scheduleError}</Box>
            {scheduleGeneratedAt
              ? `Показано последнее загруженное расписание от ${formatDateTime(scheduleGeneratedAt)}. Данные могут быть устаревшими.`
              : 'Расписание и режим запуска временно недоступны.'}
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

        {statusesLoading && !hasAnyRun ? (
          <Paper variant="outlined" sx={{ borderRadius: 3, borderColor: 'rgba(26,66,118,0.12)' }}>
            <Box sx={{ display: 'grid', placeItems: 'center', py: 7 }}>
              <CircularProgress size={30} />
            </Box>
          </Paper>
        ) : (
          <>
            <Stack spacing={1.25} sx={{ display: { xs: 'flex', lg: 'none' } }}>
              {DATA_REFRESH_TASKS.map((task) => (
                <DataUpdateCard
                  key={task.id}
                  task={task}
                  status={statuses[task.id]}
                  schedule={schedule[task.id]}
                  scheduleAvailability={scheduleAvailability}
                  now={now}
                  onOpenLog={openLog}
                />
              ))}
            </Stack>

            <TableContainer
              component={Paper}
              variant="outlined"
              tabIndex={0}
              role="region"
              aria-label="Таблица источников данных: если видны не все столбцы, прокрутите по горизонтали"
              sx={{
                display: { xs: 'none', lg: 'block' },
                borderRadius: 3,
                borderColor: 'rgba(26,66,118,0.12)',
                maxHeight: { md: 'calc(100vh - 240px)' },
                overflow: 'auto',
                '&:focus-visible': { outline: '2px solid #2563EB', outlineOffset: 2 },
              }}
            >
              <Table stickyHeader aria-label="Источники данных: статусы, автоматизация и расписание" sx={{ minWidth: 1080 }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ ...stickyFirstHeadCellSx, fontWeight: 700, color: '#17345B', width: 220 }}>
                      Сервис
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, color: '#17345B', width: 170 }}>Автоматизация</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: '#17345B', width: 300 }}>Расписание</TableCell>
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
                      scheduleAvailability={scheduleAvailability}
                      now={now}
                      onOpenLog={openLog}
                    />
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}

        {scheduleAvailability === 'available' && (
          <Typography variant="caption" sx={{ display: 'block', mt: 1.5, px: 0.5, color: MUTED_TEXT }}>
            Пункты без таймера запускаются только вручную; автоматические обновления по расписанию также учитываются в статусах.
          </Typography>
        )}
      </Container>

      <Dialog open={logTarget !== null} onClose={closeLog} maxWidth="md" fullWidth scroll="paper">
        <DialogTitle sx={{ pr: 6 }}>
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
            <Typography component="span" variant="h6" fontWeight={700} color="#17345B">
              {logTarget?.task.statusLabel ?? 'Лог обновления'}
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
          {logCheckedAt && (logRun?.status === 'running' || logError) && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              Лог загружен: {formatDateTime(logCheckedAt)}
            </Typography>
          )}
        </DialogTitle>
        <DialogContent dividers>
          {copyState === 'failed' && (
            <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>
              Браузер не разрешил доступ к буферу обмена. Выделите текст лога вручную и нажмите Ctrl+C.
            </Alert>
          )}
          {logLoading && !logRun && (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 5 }}>
              <CircularProgress size={28} />
            </Box>
          )}
          {logError && (
            <Alert
              severity={logRun ? 'warning' : 'error'}
              sx={{ mb: logRun ? 2 : 0, borderRadius: 2 }}
              action={(
                <Button
                  color="inherit"
                  size="small"
                  disabled={logLoading}
                  onClick={() => {
                    setLogLoading(true);
                    setLogRetry((value) => value + 1);
                  }}
                  sx={{ minHeight: 44 }}
                >
                  Повторить
                </Button>
              )}
            >
              {logError}
              {logRun && <Box>Показан последний загруженный лог.</Box>}
            </Alert>
          )}
          {logRun?.error_message && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>
              {logRun.error_message}
            </Alert>
          )}
          {logRun?.warning_message && (
            <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>
              {logRun.warning_message}
            </Alert>
          )}
          {logRun?.log && (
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
        <DialogActions
          disableSpacing
          sx={{ px: 3, py: 2, gap: 1, flexWrap: 'wrap', '& .MuiButton-root': { minHeight: 44, whiteSpace: 'nowrap' } }}
        >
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
