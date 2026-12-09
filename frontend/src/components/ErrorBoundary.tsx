import { Component, type ErrorInfo, type ReactNode } from 'react';
import LoadError from './LoadError';

type ErrorBoundaryProps = {
   children: ReactNode;
   /** Fill the whole screen (top level) instead of the content area. */
   fullScreen?: boolean;
};

type ErrorBoundaryState = { hasError: boolean };

/**
 * Catches errors thrown while rendering, so a crash shows an error card
 * instead of a blank page. Give it a `key` (e.g. the route) to reset it on navigation.
 */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
   state: ErrorBoundaryState = { hasError: false };

   static getDerivedStateFromError(): ErrorBoundaryState {
      return { hasError: true };
   }

   componentDidCatch(error: Error, info: ErrorInfo) {
      console.error('Unexpected error while rendering', error, info.componentStack);
   }

   render() {
      if (!this.state.hasError) {
         return this.props.children;
      }

      // LoadError translates the message itself, so it follows a language change.
      const card = (
         <LoadError
            message={{ key: 'common.unexpected_error' }}
            onRetry={() => window.location.reload()}
         />
      );
      return this.props.fullScreen ? (
         <div className="flex min-h-screen items-center justify-center bg-slate-100 p-8">
            <div className="w-full max-w-3xl">{card}</div>
         </div>
      ) : (
         card
      );
   }
}
