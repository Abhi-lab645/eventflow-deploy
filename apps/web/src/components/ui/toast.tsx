"use client";

import * as React from "react";
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from "lucide-react";
import { cn } from "../../lib/utils";

export type ToastVariant = "info" | "success" | "warning" | "danger";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}

interface ToastContextValue {
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, "id">) => void;
  removeToast: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);

  const addToast = React.useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = Math.random().toString(36).substring(2, 9);
    const newToast: ToastMessage = { ...toast, id };
    setToasts((prev) => [...prev, newToast]);

    const duration = toast.duration ?? 4000;
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
  }, []);

  const removeToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2 pointer-events-none"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onClose={() => removeToast(toast.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onClose }: { toast: ToastMessage; onClose: () => void }) {
  const icons = {
    info: <Info className="h-5 w-5 text-status-info shrink-0" />,
    success: <CheckCircle2 className="h-5 w-5 text-status-success shrink-0" />,
    warning: <AlertTriangle className="h-5 w-5 text-status-warning shrink-0" />,
    danger: <AlertCircle className="h-5 w-5 text-status-danger shrink-0" />,
  };

  const borders = {
    info: "border-status-info/30",
    success: "border-status-success/30",
    warning: "border-status-warning/30",
    danger: "border-status-danger/30",
  };

  const variant = toast.variant || "info";

  return (
    <div
      role="status"
      className={cn(
        "pointer-events-auto flex items-start gap-3 rounded-xl border bg-surface p-4 shadow-card duration-base ease-out-expo transition-all",
        borders[variant]
      )}
    >
      {icons[variant]}
      <div className="flex-1 space-y-0.5 text-left">
        <h4 className="text-sm font-semibold text-foreground">{toast.title}</h4>
        {toast.description && (
          <p className="text-xs text-foreground-secondary">{toast.description}</p>
        )}
      </div>
      <button
        onClick={onClose}
        aria-label="Close notification"
        className="shrink-0 rounded-md p-1 text-foreground-muted hover:bg-elevated hover:text-foreground transition-colors"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}

