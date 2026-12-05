import { Component } from 'react'

/**
 * Root error boundary.
 *
 * React unmounts the entire tree when any component throws during render, so
 * without a boundary one bad view takes the whole app down to a white screen.
 * This sits above <App /> and turns that into something the user can act on:
 * retry the render, reload, or copy the error for a bug report.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null, info: null, copied: false }
    this.handleRetry = this.handleRetry.bind(this)
    this.handleCopy = this.handleCopy.bind(this)
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    // Keep the component stack: it is the only way to tell which subtree
    // actually threw when the message alone is generic.
    this.setState({ info })
    console.error('Unhandled render error:', error, info?.componentStack)
  }

  handleRetry() {
    this.setState({ error: null, info: null, copied: false })
  }

  async handleCopy() {
    const { error, info } = this.state
    const payload = [
      error?.stack || String(error),
      info?.componentStack ? `\nComponent stack:${info.componentStack}` : '',
    ].filter(Boolean).join('\n')

    try {
      await navigator.clipboard.writeText(payload)
      this.setState({ copied: true })
      setTimeout(() => this.setState({ copied: false }), 2000)
    } catch {
      // Clipboard permission denied — fall back to a selectable block below.
      this.setState({ copied: false })
    }
  }

  render() {
    const { error, info, copied } = this.state
    const { children } = this.props

    if (!error) return children

    const message = error?.message || String(error)

    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          background: '#f3eee7',
          color: '#140206',
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        }}
      >
        <div
          style={{
            width: 'min(620px, 100%)',
            background: '#ffffff',
            border: '2px solid #111111',
            boxShadow: '6px 6px 0 #111111',
            padding: '28px 26px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <span style={{ width: 12, height: 12, background: '#0cb51a', border: '1.5px solid #111' }} />
            <span style={{ fontSize: 11, letterSpacing: '0.14em', fontWeight: 700 }}>
              RENDER CRASHED
            </span>
          </div>

          <h1 style={{ fontSize: 22, margin: '0 0 8px', lineHeight: 1.25 }}>
            Ye view load nahi ho paya
          </h1>
          <p style={{ fontSize: 13, lineHeight: 1.6, margin: '0 0 18px', color: '#4a4450' }}>
            Baaki app theek hai — neeche wale button se dobara try karein ya page reload karein.
          </p>

          <pre
            style={{
              margin: '0 0 18px',
              padding: '12px 14px',
              background: '#f6f3ec',
              border: '1.5px solid #111',
              fontSize: 12,
              lineHeight: 1.55,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              maxHeight: 160,
              overflow: 'auto',
            }}
          >
            {message}
          </pre>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="button"
              onClick={this.handleRetry}
              style={{
                padding: '9px 16px',
                background: '#0cb51a',
                color: '#04220a',
                border: '2px solid #111',
                boxShadow: '3px 3px 0 #111',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: '9px 16px',
                background: '#ffffff',
                color: '#140206',
                border: '2px solid #111',
                boxShadow: '3px 3px 0 #111',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Reload page
            </button>
            <button
              type="button"
              onClick={this.handleCopy}
              style={{
                padding: '9px 16px',
                background: '#ffffff',
                color: '#140206',
                border: '2px solid #111',
                boxShadow: '3px 3px 0 #111',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              {copied ? 'Copied!' : 'Copy error'}
            </button>
          </div>

          {info?.componentStack && (
            <details style={{ marginTop: 18 }}>
              <summary style={{ fontSize: 12, cursor: 'pointer', color: '#4a4450' }}>
                Component stack
              </summary>
              <pre
                style={{
                  margin: '8px 0 0',
                  padding: '10px 12px',
                  background: '#f6f3ec',
                  border: '1.5px solid #111',
                  fontSize: 11,
                  lineHeight: 1.5,
                  whiteSpace: 'pre-wrap',
                  maxHeight: 220,
                  overflow: 'auto',
                }}
              >
                {info.componentStack.trim()}
              </pre>
            </details>
          )}
        </div>
      </div>
    )
  }
}
