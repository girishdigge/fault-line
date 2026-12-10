import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";
export interface ErrorBannerProps {
  code: string;
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}
export function ErrorBanner({ code, message, onRetry, onDismiss, className }: ErrorBannerProps) {
  return (
    <div role="alert" data-tone="danger" className={cn("ds-banner", className)}>
      <CircleAlert aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
      <div className="ds-banner-body">
        <span className="ds-banner-code">{code}</span> <span>{message}</span>
      </div>
      {onRetry ? <Button size="sm" variant="danger" onClick={onRetry}>Retry</Button> : null}
      {onDismiss ? <Button size="sm" variant="ghost" onClick={onDismiss}>Dismiss</Button> : null}
    </div>
  );
}
