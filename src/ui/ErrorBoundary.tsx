// If a page throws while it draws, React removes everything it was showing: without this the whole
// app went black, with no way back but closing it. This keeps the rest of the app (the bottom bar)
// and shows a short message instead. `resetKey`: going to another page tries again.
import { Component, type ReactNode } from 'react'
import { useT } from '../lib/i18n'

export class ErrorBoundary extends Component<{ resetKey?: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(e: unknown) {
    console.error('This page could not be shown', e)
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false })
  }
  render() {
    return this.state.failed ? <PageError onRetry={() => this.setState({ failed: false })} /> : this.props.children
  }
}

function PageError({ onRetry }: { onRetry: () => void }) {
  const t = useT()
  return (
    <div className="page">
      <div className="card stack" role="alert">
        <h1 className="h2">{t('pageErrorTitle')}</h1>
        <p className="muted" style={{ margin: 0 }}>{t('pageErrorBody')}</p>
        <div className="row wrap">
          <button className="btn pri" onClick={onRetry}>{t('retry')}</button>
          <button className="btn" onClick={() => location.reload()}>{t('reloadApp')}</button>
        </div>
      </div>
    </div>
  )
}
