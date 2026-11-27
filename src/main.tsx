import { StrictMode, Component, type ReactNode, type ErrorInfo } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class RootErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('App render error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif', maxWidth: 450, margin: '60px auto', textAlign: 'center', backgroundColor: '#fff', borderRadius: 20, boxShadow: '0 10px 25px rgba(0,0,0,0.1)', border: '1px solid #e2e8f0' }}>
          <h2 style={{ color: '#047857', fontSize: 20, fontWeight: 800 }}>Mohit Kirana POS</h2>
          <p style={{ color: '#64748b', fontSize: 13, marginTop: 8 }}>The app encountered a refresh update.</p>
          <button
            onClick={() => {
              if (window.caches) {
                caches.keys().then(keys => keys.forEach(k => caches.delete(k)));
              }
              window.location.reload();
            }}
            style={{ marginTop: 16, padding: '12px 24px', backgroundColor: '#059669', color: '#fff', border: 'none', borderRadius: 12, fontWeight: 700, cursor: 'pointer', fontSize: 13 }}
          >
            Refresh App (रिफ्रेश करें)
          </button>
          <pre style={{ marginTop: 16, padding: 10, background: '#f8fafc', borderRadius: 8, fontSize: 10, textAlign: 'left', overflow: 'auto', color: '#dc2626' }}>
            {this.state.error?.message}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </StrictMode>,
)
