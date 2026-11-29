import { useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Container, Link, Paper, TextField, Typography } from '@mui/material';
import { apiClient } from '../api/client';
import { AUTH_EMAIL_STORAGE_KEY, saveAuthSession } from '../utils/auth';
import { useAgentStore } from '../stores/agentStore';
import { getSiteNavigationUrl, isPortfolioNavigationId } from '../utils/siteNavigation';

type AuthResult = {
  access_token: string;
  user: {
    id: string;
    email: string;
    capabilities?: { refresh_data: boolean; manage_settings: boolean };
  };
};

export function AuthPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const redirect = location.state as { from?: string; section?: string } | null;
  const redirectToPortfolio = redirect?.from === 'portfolio';
  const redirectToAgent = redirect?.from === 'agent';
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { data } = await apiClient.post<AuthResult>(`/auth/${isRegister ? 'register' : 'login'}`, { email, password });
      const previousEmail = localStorage.getItem(AUTH_EMAIL_STORAGE_KEY);
      if (previousEmail && previousEmail.toLowerCase() !== data.user.email.toLowerCase()) useAgentStore.getState().resetChat();
      saveAuthSession(data.access_token, data.user.email, data.user.capabilities);
      const portfolioSection = redirect?.section && isPortfolioNavigationId(redirect.section)
        ? redirect.section
        : 'portfolio';
      const destination = redirectToAgent ? 'chat' : redirectToPortfolio ? portfolioSection : 'home';
      navigate(getSiteNavigationUrl(destination), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выполнить вход');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 5, md: 10 } }}>
      <Paper elevation={2} sx={{ p: { xs: 3, sm: 5 }, borderRadius: 3 }}>
        <Typography variant="h4" fontWeight={700} gutterBottom>{isRegister ? 'Создать аккаунт' : 'Вход в аккаунт'}</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>Аккаунт доступен с любого устройства после входа по email и паролю.</Typography>
        {redirectToPortfolio && <Alert severity="info" sx={{ mb: 2 }}>Раздел «Мой портфель» доступен только после входа в аккаунт.</Alert>}
        {redirectToAgent && <Alert severity="info" sx={{ mb: 2 }}>История чатов сохраняется в вашем аккаунте. Войдите, чтобы продолжить.</Alert>}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Box component="form" onSubmit={submit} sx={{ display: 'grid', gap: 2 }}>
          <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <TextField label="Пароль" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} required inputProps={{ minLength: 10, maxLength: 128 }} helperText="Минимум 10 символов" />
          <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? 'Подождите…' : isRegister ? 'Зарегистрироваться' : 'Войти'}</Button>
        </Box>
        <Box sx={{ mt: 2, display: 'flex', justifyContent: 'space-between' }}>
          <Link component="button" type="button" onClick={() => { setIsRegister((value) => !value); setError(''); }}>
            {isRegister ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт'}
          </Link>
          <Link component={RouterLink} to="/">На главную</Link>
        </Box>
      </Paper>
    </Container>
  );
}
