import React from "react";
import { BrandMark } from "./BrandMark";

type ErrorBoundaryState = {
  hasError: boolean;
  message: string;
};

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  declare props: { children: React.ReactNode };
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Something unexpected happened.",
    };
  }

  componentDidCatch(error: Error) {
    console.error("Ember runtime error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100svh] bg-surface text-on-surface flex items-center justify-center px-4">
          <div className="max-w-md w-full rounded-[2rem] border border-outline-variant/25 bg-surface-container-lowest p-8 text-center shadow-sm">
            <div className="flex justify-center mb-5">
              <BrandMark />
            </div>
            <h1 className="font-headline text-3xl font-bold mb-3">
              The fire flickered.
            </h1>
            <p className="text-sm text-on-surface-variant mb-6 leading-relaxed">
              {this.state.message}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-full bg-primary px-6 py-3 text-sm font-bold text-on-primary hover:bg-primary-dim transition-colors cursor-pointer"
              >
                Reload page
              </button>
              <a
                href="/"
                className="rounded-full bg-surface-container-high px-6 py-3 text-sm font-bold text-on-surface hover:bg-surface-variant transition-colors"
              >
                Back home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
