import { useState, type ComponentProps, type ReactNode } from 'react';
import { DATA_REFRESH_TASKS } from '../../config/dataRefreshTasks';
import { ForecastFileDialog } from './ForecastFileDialog';
import { RefreshDataDialog } from './RefreshDataDialog';
import { refreshBondsData, refreshCouponsData } from '../../api/bonds';
import { refreshFloatersData } from '../../api/edisclosure';
import { refreshZerocuponData } from '../../api/zerocupon';
import { refreshRatingsData } from '../../api/rating';
import { refreshRuoniaData } from '../../api/ruonia';
import { uploadForecastPdf } from '../../api/forecast';
import { refreshEmitentsData } from '../../api/emitent';
import { refreshTradingHistory } from '../../api/tradingHistory';
import { refreshCurrencyRates } from '../../api/currency';
import { loadKeyRateData } from '../../api/keyrate';
import { uploadAndParseIpcFile, uploadAndParseIpcByUrl, uploadIpcWeekly } from '../../api/ipc';
import { uploadAndParseInflationExpectationsFile, uploadAndParseInflationExpectationsByUrl } from '../../api/inflationExpectations';
import { uploadAndParseInflationFile, uploadAndParseInflationByUrl } from '../../api/inflation';
import { useUiStore } from '../../stores/uiStore';
import { useBondsStore } from '../../stores/bondsStore';

const tasks = DATA_REFRESH_TASKS.map(({ id, dialogLabel }) => ({
  id,
  label: dialogLabel,
  checked: false,
}));

type RefreshOptions = Parameters<ComponentProps<typeof RefreshDataDialog>['onConfirm']>;
type RefreshStatus = ComponentProps<typeof RefreshDataDialog>['refreshStatus'];

type DataRefreshFlowProps = {
  children: (state: { open: () => void; isRefreshing: boolean }) => ReactNode;
  onRefreshRates?: () => Promise<void>;
};

export const DataRefreshFlow = ({ children, onRefreshRates }: DataRefreshFlowProps) => {
  const triggerDataRefresh = useUiStore((state) => state.triggerDataRefresh);
  const isRefreshing = useUiStore((state) => state.isDataRefreshing);
  const setDataRefreshing = useUiStore((state) => state.setDataRefreshing);
  const setError = useBondsStore((state) => state.setError);
  const [open, setOpen] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<RefreshStatus>({});
  const [pending, setPending] = useState<RefreshOptions | null>(null);

  const runRefresh = async (options: RefreshOptions, forecastFile?: File) => {
    const [
      selectedTasks, forceUpdateRatings, forceRefreshCoupons, floatersProvider, ipcFile,
      inflationExpectationsFile, inflationFile, inflationExpectationsUrl, inflationUrl, ipcUrl,
    ] = options;
    if (useUiStore.getState().isDataRefreshing) return;
    setDataRefreshing(true);
    setError(null);

    const initialStatus: RefreshStatus = {};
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

    const taskHandlers: Record<string, () => Promise<void>> = {
      bonds: async () => {
        await refreshBondsData();
        triggerDataRefresh();
      },
      zerocupon: async () => {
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
        console.error(`Не удалось обновить задачу ${taskId}`, error);
        setRefreshStatus(prev => ({
          ...prev,
          [taskId]: { status: 'error', error: errorMessage },
        }));
      }
    });

    try {
      await Promise.allSettled(promises);

      const panelTasks = ['currency', 'ruonia', 'keyrate'];
      if (selectedTasks.some((id) => panelTasks.includes(id))) {
        await onRefreshRates?.();
      }
    } finally {
      setDataRefreshing(false);
    }
  };

  return (
    <>
      {children({ open: () => setOpen(true), isRefreshing })}
      <RefreshDataDialog
        open={open}
        onClose={() => {
          if (!isRefreshing) {
            setOpen(false);
            setRefreshStatus({});
          }
        }}
        onConfirm={async (...options) => {
          if (options[0].includes('forecast')) {
            setPending(options);
            return;
          }
          await runRefresh(options);
        }}
        tasks={tasks}
        isRefreshing={isRefreshing}
        refreshStatus={refreshStatus}
      />
      <ForecastFileDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={(file) => {
          if (!pending) return;
          setPending(null);
          void runRefresh(pending, file);
        }}
      />
    </>
  );
};
