import { Component, type ErrorInfo, type ReactNode } from 'react'
import { copyDebugBundle, recordError } from '../lib/telemetry'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
  copied: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, copied: false }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error, copied: false }
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    recordError(error)
  }

  private async copyBundle() {
    const ok = await copyDebugBundle()
    this.setState({ copied: ok })
  }

  render() {
    const { error, copied } = this.state
    if (!error) return this.props.children
    return (
      <main className="app crash" data-theme="persona-5">
        <p className="kicker">Something snapped</p>
        <h1>ONE<br />MORE?</h1>
        <p className="crash-note">The simulator hit an unexpected error. Your save on this device is untouched. Copy a debug bundle (seed, action log, versions — no account data) if you want to file a report.</p>
        <pre className="crash-message">{error.message}</pre>
        <div className="save-actions">
          <button type="button" onClick={() => { void this.copyBundle() }}>{copied ? 'Copied' : 'Copy debug bundle'}</button>
          <button type="button" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </main>
    )
  }
}
