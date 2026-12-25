import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './contexts/auth';
import { ThemeProvider } from './contexts/theme';
import App from './App';
import './styles.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 20_000, retry: 1, refetchOnWindowFocus: true } },
});

// Keep an unexpected component error from leaving the entire page blank.
type ErrorBoundaryState = { error: Error | null };
class AppErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Campus Atlas render error:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#101713', color: '#e7f0e9', fontFamily: 'system-ui, sans-serif' }}>
          <section style={{ width: 'min(100%, 520px)', padding: 28, border: '1px solid #3b4c41', borderRadius: 16, background: '#17211b' }}>
            <p style={{ margin: '0 0 8px', color: '#68e2ad', fontSize: 12, fontWeight: 700, letterSpacing: '.12em' }}>CAMPUS ATLAS</p>
            <h1 style={{ margin: '0 0 10px', fontSize: 24 }}>The page could not be displayed.</h1>
            <p style={{ margin: '0 0 20px', color: '#a7b7ad', lineHeight: 1.6 }}>An unexpected frontend error occurred. Reload the page. If the problem continues, check the browser console and share the error details.</p>
            <button onClick={() => window.location.reload()} style={{ border: 0, borderRadius: 8, padding: '11px 16px', background: '#33db99', color: '#082418', fontWeight: 700, cursor: 'pointer' }}>Reload application</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter><AppErrorBoundary><App /></AppErrorBoundary></BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
