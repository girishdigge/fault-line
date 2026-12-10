import { X } from "lucide-react";
import { Dialog as Primitive } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "./IconButton";
export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;
export interface DialogContentProps {
  title: string;
  description?: string;
  children?: ReactNode;
  className?: string;
}
/** Modal dialog: focus is trapped, Escape closes, focus returns to the trigger (Radix). */
export function DialogContent({ title, description, children, className }: DialogContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="ds-overlay" />
      <Primitive.Content className={cn("ds-pop ds-dialog", className)} {...(description ? {} : { "aria-describedby": undefined })}>
        <div className="flex items-start justify-between gap-2">
          <Primitive.Title className="ds-dialog-title">{title}</Primitive.Title>
          <Primitive.Close asChild><IconButton label="Close dialog" icon={<X size={16} />} size="sm" /></Primitive.Close>
        </div>
        {description ? <Primitive.Description className="ds-dialog-desc">{description}</Primitive.Description> : null}
        {children}
      </Primitive.Content>
    </Primitive.Portal>
  );
}
