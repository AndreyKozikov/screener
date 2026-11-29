import React, { useCallback, useRef, useState } from 'react';
import { Box, Chip, IconButton, InputBase, Tooltip } from '@mui/material';
import { keyframes } from '@emotion/react';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import { homePageInset, homePageTypography } from '../../theme/theme';

const HUB_QUERY_EXAMPLES = [
  { label: 'Доходность от 15%', query: 'Подбери рублёвые облигации с доходностью к погашению от 15%' },
  { label: 'Ключевая ставка', query: 'Покажи последнее значение ключевой ставки с датой' },
  { label: 'Выпуск по ISIN', query: 'Расскажи об облигации RU000A10D9J2' },
];

const orbSpin = keyframes`
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
`;

export interface HubQueryBarProps {
  /** Вызывается при отправке запроса через Enter или кнопку. */
  onSubmit?: (query: string) => void;
}

/**
 * Поле запроса к ассистенту и примеры для быстрого заполнения.
 */
export const HubQueryBar: React.FC<HubQueryBarProps> = ({ onSubmit }) => {
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isEmpty = value.trim().length === 0;

  const handleSubmit = useCallback(() => {
    if (isEmpty) return;
    onSubmit?.(value.trim());
  }, [isEmpty, onSubmit, value]);

  const handleChipClick = useCallback((example: string) => {
    setValue(example);
    inputRef.current?.focus();
  }, []);

  return (
    <Box
      component="section"
      aria-label="Строка интеллектуального запроса"
      sx={{
        width: '100%',
        maxWidth: 1660,
        mx: 'auto',
        px: homePageInset,
        pb: { xs: 2, md: 3 },
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: { xs: 1.25, md: 1.5 },
      }}
    >
      <Box
        sx={{
          width: '100%',
          maxWidth: 880,
          display: 'flex',
          alignItems: 'center',
          gap: { xs: 1, md: 1.5 },
        }}
      >
        <Box
          aria-hidden="true"
          sx={{
            position: 'relative',
            flexShrink: 0,
            width: { xs: 40, md: 52 },
            height: { xs: 40, md: 52 },
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            color: '#FFFFFF',
            background: 'conic-gradient(from 180deg, #7C5CFF, #4FA3FF, #C86DFF, #7C5CFF)',
            boxShadow: '0 10px 26px rgba(104, 92, 255, 0.35), inset 0 1px 0 rgba(255,255,255,0.6)',
            '&::before': {
              content: '""',
              position: 'absolute',
              inset: -3,
              borderRadius: '50%',
              background: 'conic-gradient(from 0deg, rgba(124,92,255,0.0), rgba(79,163,255,0.55), rgba(200,109,255,0.0))',
              animation: `${orbSpin} 6s linear infinite`,
              zIndex: -1,
              filter: 'blur(4px)',
            },
            '@media (prefers-reduced-motion: reduce)': { '&::before': { animation: 'none' } },
          }}
        >
          <AutoAwesomeRoundedIcon sx={{ fontSize: { xs: 20, md: 26 } }} />
        </Box>

        <Box
          onClick={() => inputRef.current?.focus()}
          sx={{
            position: 'relative',
            flexGrow: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            pl: { xs: 2, md: 2.75 },
            pr: { xs: 0.75, md: 1 },
            py: { xs: 0.75, md: 0.9 },
            borderRadius: '999px',
            border: `1px solid ${focused ? 'rgba(124, 92, 255, 0.55)' : 'rgba(255,255,255,0.82)'}`,
            background: 'rgba(255,255,255,0.62)',
            backdropFilter: 'blur(22px) saturate(150%)',
            boxShadow: focused
              ? '0 16px 40px rgba(104, 92, 255, 0.22), 0 0 0 4px rgba(124, 92, 255, 0.12), inset 0 1px 0 rgba(255,255,255,0.9)'
              : '0 14px 34px rgba(68, 104, 171, 0.14), inset 0 1px 0 rgba(255,255,255,0.9)',
            transition: 'box-shadow 220ms ease, border-color 220ms ease, background 220ms ease',
            cursor: 'text',
            '&:hover': { background: 'rgba(255,255,255,0.72)' },
          }}
        >
          <Box sx={{ position: 'relative', flexGrow: 1, minWidth: 0, display: 'flex', alignItems: 'center' }}>
            <InputBase
              inputRef={inputRef}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Вопрос…"
              inputProps={{ 'aria-label': 'Запрос к ассистенту BondsScreener', maxLength: 500 }}
              fullWidth
              sx={{
                fontSize: homePageTypography.body,
                fontWeight: 400,
                color: '#10264A',
                '& .MuiInputBase-input': {
                  p: 0,
                  minHeight: { xs: 28, md: 32 },
                  height: 'auto',
                  lineHeight: 1.5,
                  '&::placeholder': { color: '#5B739A', opacity: 1 },
                },
              }}
            />
          </Box>

          <Tooltip title={isEmpty ? 'Введите запрос' : 'Отправить запрос'} placement="top">
            <span>
              <IconButton
                aria-label="Отправить запрос"
                onClick={(event) => {
                  event.stopPropagation();
                  handleSubmit();
                }}
                disabled={isEmpty}
                sx={{
                  width: { xs: 38, md: 44 },
                  height: { xs: 38, md: 44 },
                  color: '#FFFFFF',
                  background: 'linear-gradient(135deg, #7C5CFF 0%, #4FA3FF 100%)',
                  boxShadow: '0 8px 20px rgba(104, 92, 255, 0.32)',
                  transition: 'transform 180ms ease, box-shadow 180ms ease, opacity 180ms ease',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #6C4BF5 0%, #3F95FF 100%)',
                    transform: 'translateX(1px) translateY(-1px)',
                    boxShadow: '0 12px 26px rgba(104, 92, 255, 0.4)',
                  },
                  '&.Mui-disabled': {
                    color: '#FFFFFF',
                    opacity: 0.55,
                    background: 'linear-gradient(135deg, #9D8CFF 0%, #8DC0FF 100%)',
                    boxShadow: 'none',
                  },
                  '@media (max-width: 899px), (pointer: coarse)': {
                    '&::after': {
                      content: '""',
                      position: 'absolute',
                      inset: { xs: -3, md: 0 },
                    },
                  },
                }}
              >
                <SendRoundedIcon sx={{ fontSize: { xs: 18, md: 21 }, transform: 'rotate(-20deg) translateX(1px)' }} />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      </Box>

      <Box
        role="group"
        aria-label="Примеры запросов"
        sx={{
          width: '100%',
          maxWidth: 880,
          display: 'flex',
          alignItems: 'center',
          justifyContent: { xs: 'flex-start', md: 'center' },
          flexWrap: 'wrap',
          gap: 1,
          '@media (max-width: 899px), (pointer: coarse)': { rowGap: 1.5 },
          pl: { xs: 0, md: 0 },
        }}
      >
        {HUB_QUERY_EXAMPLES.map((example, index) => {
          const highlighted = index === 0;
          return (
            <Chip
              key={example.label}
              label={example.label}
              onClick={() => handleChipClick(example.query)}
              clickable
              sx={{
                position: 'relative',
                minHeight: 32,
                height: 'auto',
                px: 0.5,
                fontSize: homePageTypography.caption,
                fontWeight: 600,
                color: highlighted ? '#5B3BE8' : '#1D355B',
                border: `1px solid ${highlighted ? 'rgba(124, 92, 255, 0.45)' : 'rgba(255,255,255,0.84)'}`,
                background: highlighted
                  ? 'linear-gradient(135deg, rgba(124,92,255,0.18), rgba(79,163,255,0.16))'
                  : 'rgba(255,255,255,0.56)',
                backdropFilter: 'blur(14px) saturate(140%)',
                boxShadow: '0 4px 12px rgba(68, 104, 171, 0.1), inset 0 1px 0 rgba(255,255,255,0.85)',
                transition: 'transform 180ms ease, background 180ms ease, box-shadow 180ms ease',
                '&:hover': {
                  transform: 'translateY(-1px)',
                  background: highlighted
                    ? 'linear-gradient(135deg, rgba(124,92,255,0.28), rgba(79,163,255,0.24))'
                    : 'rgba(255,255,255,0.78)',
                  boxShadow: '0 8px 18px rgba(68, 104, 171, 0.16), inset 0 1px 0 rgba(255,255,255,0.95)',
                },
                '& .MuiChip-label': { px: 1.25, py: 0.5, whiteSpace: 'normal', overflowWrap: 'anywhere' },
                '@media (max-width: 899px), (pointer: coarse)': {
                  '&::after': {
                    content: '""',
                    position: 'absolute',
                    inset: '-6px 0',
                  },
                },
              }}
            />
          );
        })}
      </Box>
    </Box>
  );
};

export default HubQueryBar;
