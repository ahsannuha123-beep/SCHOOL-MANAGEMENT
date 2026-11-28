import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AmbientGlassBackground } from './AmbientGlassBackground';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  isFirestorePermission: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
    isFirestorePermission: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    let message = error.message || 'An unexpected error occurred.';
    let isFirestorePermission = false;
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.operationType && parsed.error) {
        isFirestorePermission = true;
        message = `Database access error (${parsed.operationType} on ${parsed.path || 'record'}): ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, errorMessage: message, isFirestorePermission };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="relative min-h-screen flex items-center justify-center p-6 text-[var(--af-body)]">
          <AmbientGlassBackground />
          <div className="relative z-10 max-w-lg w-full af-card border border-[var(--af-border)] p-6">
            <h2 className="text-lg font-semibold text-[var(--af-heading)] mb-2">
              {this.state.isFirestorePermission ? 'Permission or Data Sync Issue' : 'Application Error'}
            </h2>
            <p className="text-sm text-[var(--af-body)] mb-4 leading-relaxed">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="af-btn-primary px-4 py-2 text-sm font-medium rounded-lg cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
