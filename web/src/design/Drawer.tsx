import { X } from "lucide-react";
import { Dialog as Primitive } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "./IconButton";
export const Drawer = Primitive.Root;
export const DrawerTrigger = Primitive.Trigger;
export const DrawerClose = Primitive.Close;
export interface DrawerContentProps {
  title: string;
  side?: "left" | "right";
  children?: ReactNode;
  className?: string;
}
/** A side panel built on the modal dialog primitive: same focus trap, Escape and focus return. */
export function DrawerContent({ title, side = "right", children, className }: DrawerContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="ds-overlay" />
      <Primitive.Content aria-describedby={undefined} data-side={side} className={cn("ds-pop ds-drawer", className)}>
        <div className="mb-3 flex items-start justify-between gap-2">
          <Primitive.Title className="ds-dialog-title">{title}</Primitive.Title>
          <Primitive.Close asChild><IconButton label="Close drawer" icon={<X size={16} />} size="sm" /></Primitive.Close>
        </div>
        {children}
      </Primitive.Content>
    </Primitive.Portal>
  );
}
