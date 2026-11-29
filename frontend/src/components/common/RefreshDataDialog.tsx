import React, { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  FormGroup,
  FormControlLabel,
  Checkbox,
  Box,
  Typography,
  LinearProgress,
  Alert,
  Select,
  MenuItem,
  Chip,
  TextField,
  Divider,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import LinkIcon from '@mui/icons-material/Link';

export interface RefreshTask {
  id: string;
  label: string;
  checked: boolean;
}

interface RefreshDataDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (
    selectedTasks: string[],
    forceUpdateRatings?: boolean,
    forceRefreshCoupons?: boolean,
    floatersProvider?: string,
    ipcFile?: File | null,
    inflationExpectationsFile?: File | null,
    inflationFile?: File | null,
    inflationExpectationsUrl?: string,
    inflationUrl?: string,
    ipcUrl?: string,
  ) => Promise<void>;
  tasks: RefreshTask[];
  isRefreshing: boolean;
  refreshStatus: Record<string, { status: 'idle' | 'loading' | 'success' | 'error'; error?: string }>;
}

/**
 * RefreshDataDialog Component
 * 
 * Modal dialog for selecting which data refresh tasks to execute
 */
export const RefreshDataDialog: React.FC<RefreshDataDialogProps> = ({
  open,
  onClose,
  onConfirm,
  tasks,
  isRefreshing,
  refreshStatus,
}) => {
  const [selectedTasks, setSelectedTasks] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    tasks.forEach(task => {
      initial[task.id] = task.checked;
    });
    return initial;
  });
  const [forceUpdateRatings, setForceUpdateRatings] = useState(false);
  const [forceRefreshCoupons, setForceRefreshCoupons] = useState(false);
  const [floatersProvider, setFloatersProvider] = useState<string>('gemini');
  const [ipcFile, setIpcFile] = useState<File | null>(null);
  const [ipcFileError, setIpcFileError] = useState<string | null>(null);
  const [ipcUrl, setIpcUrl] = useState('');
  const [ipcUrlError, setIpcUrlError] = useState<string | null>(null);
  const ipcFileInputRef = useRef<HTMLInputElement>(null);
  const [inflationExpectationsFile, setInflationExpectationsFile] = useState<File | null>(null);
  const [inflationExpectationsFileError, setInflationExpectationsFileError] = useState<string | null>(null);
  const inflationExpectationsFileInputRef = useRef<HTMLInputElement>(null);
  const [inflationExpectationsUrl, setInflationExpectationsUrl] = useState('');
  const [inflationExpectationsUrlError, setInflationExpectationsUrlError] = useState<string | null>(null);
  const [inflationFile, setInflationFile] = useState<File | null>(null);
  const [inflationFileError, setInflationFileError] = useState<string | null>(null);
  const inflationFileInputRef = useRef<HTMLInputElement>(null);
  const [inflationUrl, setInflationUrl] = useState('');
  const [inflationUrlError, setInflationUrlError] = useState<string | null>(null);

  // Reset selected tasks when dialog opens or tasks change
  useEffect(() => {
    if (open) {
      const initial: Record<string, boolean> = {};
      tasks.forEach(task => {
        initial[task.id] = task.checked;
      });
      setSelectedTasks(initial);
      setForceUpdateRatings(false);
      setForceRefreshCoupons(false);
      setFloatersProvider('gemini');
      setIpcFile(null);
      setIpcFileError(null);
      setIpcUrl('');
      setIpcUrlError(null);
      if (ipcFileInputRef.current) {
        ipcFileInputRef.current.value = '';
      }
      setInflationExpectationsFile(null);
      setInflationExpectationsFileError(null);
      setInflationExpectationsUrl('');
      setInflationExpectationsUrlError(null);
      if (inflationExpectationsFileInputRef.current) {
        inflationExpectationsFileInputRef.current.value = '';
      }
      setInflationFile(null);
      setInflationFileError(null);
      setInflationUrl('');
      setInflationUrlError(null);
      if (inflationFileInputRef.current) {
        inflationFileInputRef.current.value = '';
      }
    }
  }, [open, tasks]);

  const handleTaskToggle = (taskId: string) => {
    setSelectedTasks(prev => ({
      ...prev,
      [taskId]: !prev[taskId],
    }));
  };

  const handleIpcFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setIpcFileError(null);
    if (!file) {
      setIpcFile(null);
      return;
    }
    const name = file.name.toLowerCase();
    if (!name.endsWith('.xlsx')) {
      setIpcFileError('Допустим только формат .xlsx');
      setIpcFile(null);
      return;
    }
    setIpcFile(file);
  };

  const handleInflationExpectationsFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setInflationExpectationsFileError(null);
    if (!file) {
      setInflationExpectationsFile(null);
      return;
    }
    const name = file.name.toLowerCase();
    if (!name.endsWith('.xlsx')) {
      setInflationExpectationsFileError('Допустим только формат .xlsx');
      setInflationExpectationsFile(null);
      return;
    }
    setInflationExpectationsFile(file);
  };

  const handleInflationFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setInflationFileError(null);
    if (!file) {
      setInflationFile(null);
      return;
    }
    const name = file.name.toLowerCase();
    if (!name.endsWith('.xlsx')) {
      setInflationFileError('Допустим только формат .xlsx');
      setInflationFile(null);
      return;
    }
    setInflationFile(file);
  };

  const validateUrl = (value: string): string | null => {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return 'URL должен начинаться с http:// или https://';
      }
      return null;
    } catch {
      return 'Некорректный URL';
    }
  };

  const handleInflationExpectationsUrlChange = (value: string) => {
    setInflationExpectationsUrlError(null);
    setInflationExpectationsUrl(value);
  };

  const handleIpcUrlChange = (value: string) => {
    setIpcUrlError(null);
    setIpcUrl(value);
  };

  const handleInflationUrlChange = (value: string) => {
    setInflationUrlError(null);
    setInflationUrl(value);
  };

  const handleConfirm = async () => {
    const selected = tasks
      .filter(task => selectedTasks[task.id])
      .map(task => task.id);

    if (selected.length === 0) {
      return;
    }

    const inflationExpectationsUrlErrorValue = selectedTasks['inflation-expectations']
      ? validateUrl(inflationExpectationsUrl)
      : null;
    const inflationUrlErrorValue = selectedTasks['inflation']
      ? validateUrl(inflationUrl)
      : null;
    const ipcUrlErrorValue = selectedTasks['ipc']
      ? validateUrl(ipcUrl)
      : null;
    if (inflationExpectationsUrlErrorValue) {
      setInflationExpectationsUrlError(inflationExpectationsUrlErrorValue);
      return;
    }
    if (inflationUrlErrorValue) {
      setInflationUrlError(inflationUrlErrorValue);
      return;
    }
    if (ipcUrlErrorValue) {
      setIpcUrlError(ipcUrlErrorValue);
      return;
    }

    // Close dialog immediately without waiting for server response
    onClose();
    // Start refresh in background (fire and forget)
    void onConfirm(selected, forceUpdateRatings, forceRefreshCoupons, floatersProvider, ipcFile, inflationExpectationsFile, inflationFile, inflationExpectationsUrl.trim(), inflationUrl.trim(), ipcUrl.trim());
  };

  const handleClose = () => {
    if (!isRefreshing) {
      setIpcFile(null);
      setIpcFileError(null);
      setIpcUrl('');
      setIpcUrlError(null);
      if (ipcFileInputRef.current) {
        ipcFileInputRef.current.value = '';
      }
      setInflationExpectationsFile(null);
      setInflationExpectationsFileError(null);
      setInflationExpectationsUrl('');
      setInflationExpectationsUrlError(null);
      if (inflationExpectationsFileInputRef.current) {
        inflationExpectationsFileInputRef.current.value = '';
      }
      setInflationFile(null);
      setInflationFileError(null);
      setInflationUrl('');
      setInflationUrlError(null);
      if (inflationFileInputRef.current) {
        inflationFileInputRef.current.value = '';
      }
      onClose();
    }
  };

  const selectedCount = tasks.filter(task => selectedTasks[task.id]).length;
  const hasSelection = selectedCount > 0;

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="refresh-data-dialog-title"
      PaperProps={{
        sx: {
          borderRadius: '20px',
          border: '1px solid #E2E8F0',
        },
      }}
    >
      <DialogTitle id="refresh-data-dialog-title">
        Обновить данные
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Выберите задачи для обновления. Выбранные задачи будут выполнены параллельно.
        </Typography>

        <FormGroup>
          {tasks.map((task) => {
            const taskStatus = refreshStatus[task.id] || { status: 'idle' as const };
            const isTaskLoading = taskStatus.status === 'loading';
            const isTaskSuccess = taskStatus.status === 'success';
            const isTaskError = taskStatus.status === 'error';
            const isRatingsTask = task.id === 'ratings';
            const isCouponsTask = task.id === 'coupons';
            const isFloatersTask = task.id === 'floaters';
            const isIpcTask = task.id === 'ipc';
            const isInflationExpectationsTask = task.id === 'inflation-expectations';
            const isInflationTask = task.id === 'inflation';

            return (
              <Box key={task.id} sx={{ mb: 2 }}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={selectedTasks[task.id]}
                      onChange={() => handleTaskToggle(task.id)}
                      disabled={isRefreshing}
                    />
                  }
                  label={task.label}
                />
                {isRatingsTask && selectedTasks[task.id] && (
                  <Box sx={{ ml: 4, mt: 1 }}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={forceUpdateRatings}
                          onChange={(e) => setForceUpdateRatings(e.target.checked)}
                          disabled={isRefreshing}
                          size="small"
                        />
                      }
                      label={
                        <Typography variant="body2" color="text.secondary">
                          Принудительно обновить все рейтинги (игнорировать дату последнего обновления)
                        </Typography>
                      }
                    />
                  </Box>
                )}
                {isCouponsTask && selectedTasks[task.id] && (
                  <Box sx={{ ml: 4, mt: 1 }}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={forceRefreshCoupons}
                          onChange={(e) => setForceRefreshCoupons(e.target.checked)}
                          disabled={isRefreshing}
                          size="small"
                        />
                      }
                      label={
                        <Typography variant="body2" color="text.secondary">
                          Принудительно обновить купоны (игнорировать кэш, обновить все данные с MOEX API)
                        </Typography>
                      }
                    />
                  </Box>
                )}
                {isFloatersTask && selectedTasks[task.id] && (
                  <Box sx={{ ml: 4, mt: 1 }}>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Выберите AI провайдер:
                    </Typography>
                    <Select
                      size="small"
                      value={floatersProvider}
                      onChange={(e) => setFloatersProvider(e.target.value)}
                      disabled={isRefreshing}
                      sx={{ minWidth: 240 }}
                    >
                      <MenuItem value="gemini">Google Gemini 2.5 Flash Lite</MenuItem>
                      <MenuItem value="gemini-flash">Google Gemini 2.5 Flash</MenuItem>
                      <MenuItem value="gemini-2.5-pro">Google Gemini 2.5 Pro</MenuItem>
                      <MenuItem value="gemini-2-flash">Google Gemini 2 Flash</MenuItem>
                      <MenuItem value="gemini-3-flash">Google Gemini 3 Flash</MenuItem>
                      <MenuItem value="gemini-3.1-pro">Google Gemini 3.1 Pro</MenuItem>
                      <MenuItem value="openai-gpt-5.1">OpenAI GPT-5.1</MenuItem>
                      <MenuItem value="openrouter">OpenRouter: Gemini 2.5 Flash Lite</MenuItem>
                      <MenuItem value="local">Локальная модель (Qwen3-4B)</MenuItem>
                    </Select>
                  </Box>
                )}
                {isIpcTask && selectedTasks[task.id] && (
                  <Box
                    sx={{
                      ml: 4,
                      mt: 1,
                      p: 1.5,
                      bgcolor: '#F8FAFC',
                      borderRadius: '12px',
                      border: '1px dashed #CBD5E1',
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5, color: '#334155' }}>
                      Файл данных Росстата (.xlsx):
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                      Выберите Excel-файл с индексами ИПЦ либо укажите прямую ссылку на файл. Ссылку на актуальный файл можно взять на странице Росстата «Цены, инфляция» (https://rosstat.gov.ru/statistics/price) в подразделе «Индексы потребительских цен» → пункт «Индексы потребительских цен на товары и услуги по Российской Федерации, федеральным округам и субъектам Российской Федерации (с 2022 г.)». Сервис сам скачает файл по ссылке и удалит его после обработки.
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                      <input
                        ref={ipcFileInputRef}
                        type="file"
                        accept=".xlsx"
                        onChange={handleIpcFileChange}
                        style={{ display: 'none' }}
                        id="ipc-excel-upload-input"
                        disabled={isRefreshing}
                      />
                      <label htmlFor="ipc-excel-upload-input">
                        <Button
                          variant="outlined"
                          component="span"
                          size="small"
                          startIcon={<UploadFileIcon />}
                          disabled={isRefreshing}
                          sx={{ borderRadius: '8px', textTransform: 'none' }}
                        >
                          {ipcFile ? 'Заменить файл' : 'Выбрать Excel файл'}
                        </Button>
                      </label>
                      {ipcFile ? (
                        <Chip
                          label={ipcFile.name}
                          size="small"
                          onDelete={() => {
                            setIpcFile(null);
                            if (ipcFileInputRef.current) {
                              ipcFileInputRef.current.value = '';
                            }
                          }}
                          disabled={isRefreshing}
                          color="primary"
                          variant="outlined"
                        />
                      ) : (
                        <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                          (файл не выбран)
                        </Typography>
                      )}
                    </Box>
                    <Divider sx={{ my: 1.5 }}>
                      <Typography variant="caption" color="text.secondary">или</Typography>
                    </Divider>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="https://rosstat.gov.ru/storage/mediabank/ipc_RF_fo_sub_10-2026.xlsx"
                        value={ipcUrl}
                        onChange={(e) => handleIpcUrlChange(e.target.value)}
                        disabled={isRefreshing || !!ipcFile}
                        error={!!ipcUrlError}
                        helperText={ipcUrlError}
                        InputProps={{
                          startAdornment: <LinkIcon sx={{ mr: 1, color: 'text.secondary', fontSize: 18 }} />,
                        }}
                      />
                    </Box>
                    {ipcFileError && (
                      <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5 }}>
                        {ipcFileError}
                      </Typography>
                    )}
                  </Box>
                )}
                {isInflationExpectationsTask && selectedTasks[task.id] && (
                  <Box
                    sx={{
                      ml: 4,
                      mt: 1,
                      p: 1.5,
                      bgcolor: '#F8FAFC',
                      borderRadius: '12px',
                      border: '1px dashed #CBD5E1',
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5, color: '#334155' }}>
                      Файл данных инфляционных ожиданий (.xlsx):
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                      Выберите Excel-файл с данными инфляционных ожиданий либо укажите прямую ссылку на файл. Ссылку на актуальный файл можно взять на странице Банка России «Инфляционные ожидания» в разделе «Статистические данные»: https://cbr.ru/statistics/ddkp/inflationary_expectations/. Сервис сам скачает файл по ссылке и удалит его после обработки.
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                      <input
                        ref={inflationExpectationsFileInputRef}
                        type="file"
                        accept=".xlsx"
                        onChange={handleInflationExpectationsFileChange}
                        style={{ display: 'none' }}
                        id="inflation-expectations-excel-upload-input"
                        disabled={isRefreshing}
                      />
                      <label htmlFor="inflation-expectations-excel-upload-input">
                        <Button
                          variant="outlined"
                          component="span"
                          size="small"
                          startIcon={<UploadFileIcon />}
                          disabled={isRefreshing}
                          sx={{ borderRadius: '8px', textTransform: 'none' }}
                        >
                          {inflationExpectationsFile ? 'Заменить файл' : 'Выбрать Excel файл'}
                        </Button>
                      </label>
                      {inflationExpectationsFile ? (
                        <Chip
                          label={inflationExpectationsFile.name}
                          size="small"
                          onDelete={() => {
                            setInflationExpectationsFile(null);
                            if (inflationExpectationsFileInputRef.current) {
                              inflationExpectationsFileInputRef.current.value = '';
                            }
                          }}
                          disabled={isRefreshing}
                          color="primary"
                          variant="outlined"
                        />
                      ) : (
                        <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                          (файл не выбран)
                        </Typography>
                      )}
                    </Box>
                    <Divider sx={{ my: 1.5 }}>
                      <Typography variant="caption" color="text.secondary">или</Typography>
                    </Divider>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="https://cbr.ru/Collection/Collection/File/64542/Infl_exp_26-11.xlsx"
                        value={inflationExpectationsUrl}
                        onChange={(e) => handleInflationExpectationsUrlChange(e.target.value)}
                        disabled={isRefreshing || !!inflationExpectationsFile}
                        error={!!inflationExpectationsUrlError}
                        helperText={inflationExpectationsUrlError}
                        InputProps={{
                          startAdornment: <LinkIcon sx={{ mr: 1, color: 'text.secondary', fontSize: 18 }} />,
                        }}
                      />
                    </Box>
                    {inflationExpectationsFileError && (
                      <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5 }}>
                        {inflationExpectationsFileError}
                      </Typography>
                    )}
                  </Box>
                )}
                {isInflationTask && selectedTasks[task.id] && (
                  <Box
                    sx={{
                      ml: 4,
                      mt: 1,
                      p: 1.5,
                      bgcolor: '#F8FAFC',
                      borderRadius: '12px',
                      border: '1px dashed #CBD5E1',
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5, color: '#334155' }}>
                      Файл данных по инфляции (.xlsx):
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                      Выберите Excel-файл с данными по инфляции либо укажите прямую ссылку на файл. Ссылку на актуальный файл можно взять на странице Банка России «Аналитические показатели ценовой динамики» в пункте «Оценки трендовой инфляции и модифицированных показателей базовой инфляции»: https://cbr.ru/statistics/ddkp/aipd/. Сервис сам скачает файл по ссылке и удалит его после обработки.
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                      <input
                        ref={inflationFileInputRef}
                        type="file"
                        accept=".xlsx"
                        onChange={handleInflationFileChange}
                        style={{ display: 'none' }}
                        id="inflation-excel-upload-input"
                        disabled={isRefreshing}
                      />
                      <label htmlFor="inflation-excel-upload-input">
                        <Button
                          variant="outlined"
                          component="span"
                          size="small"
                          startIcon={<UploadFileIcon />}
                          disabled={isRefreshing}
                          sx={{ borderRadius: '8px', textTransform: 'none' }}
                        >
                          {inflationFile ? 'Заменить файл' : 'Выбрать Excel файл'}
                        </Button>
                      </label>
                      {inflationFile ? (
                        <Chip
                          label={inflationFile.name}
                          size="small"
                          onDelete={() => {
                            setInflationFile(null);
                            if (inflationFileInputRef.current) {
                              inflationFileInputRef.current.value = '';
                            }
                          }}
                          disabled={isRefreshing}
                          color="primary"
                          variant="outlined"
                        />
                      ) : (
                        <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                          (файл не выбран)
                        </Typography>
                      )}
                    </Box>
                    <Divider sx={{ my: 1.5 }}>
                      <Typography variant="caption" color="text.secondary">или</Typography>
                    </Divider>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="https://cbr.ru/Content/Document/File/108633/est_infl.xlsx"
                        value={inflationUrl}
                        onChange={(e) => handleInflationUrlChange(e.target.value)}
                        disabled={isRefreshing || !!inflationFile}
                        error={!!inflationUrlError}
                        helperText={inflationUrlError}
                        InputProps={{
                          startAdornment: <LinkIcon sx={{ mr: 1, color: 'text.secondary', fontSize: 18 }} />,
                        }}
                      />
                    </Box>
                    {inflationFileError && (
                      <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5 }}>
                        {inflationFileError}
                      </Typography>
                    )}
                  </Box>
                )}
                {isTaskLoading && (
                  <Box sx={{ mt: 1, ml: 4 }}>
                    <LinearProgress />
                  </Box>
                )}
                {isTaskSuccess && (
                  <Alert severity="success" sx={{ mt: 1, ml: 4 }}>
                    Успешно обновлено
                  </Alert>
                )}
                {isTaskError && (
                  <Alert severity="error" sx={{ mt: 1, ml: 4 }}>
                    {taskStatus.error || 'Ошибка при обновлении'}
                  </Alert>
                )}
              </Box>
            );
          })}
        </FormGroup>

        {!hasSelection && !isRefreshing && (
          <Alert severity="info" sx={{ mt: 2 }}>
            Выберите хотя бы одну задачу для обновления
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button
          onClick={handleClose}
          disabled={isRefreshing}
        >
          {isRefreshing ? 'Закрыть (после завершения)' : 'Отмена'}
        </Button>
        <Button
          onClick={handleConfirm}
          variant="contained"
          startIcon={isRefreshing ? <RefreshIcon /> : undefined}
          disabled={!hasSelection || isRefreshing}
        >
          {isRefreshing ? 'Обновление...' : 'Обновить'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};



