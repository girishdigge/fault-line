import { Tooltip as Primitive } from "radix-ui";
import type { ReactElement, ReactNode } from "react";
export const TooltipProvider = Primitive.Provider;
/** Wraps one focusable child. The tooltip text describes the child; it does not replace its accessible name. */
export function Tooltip({ content, children, side = "top" }: { content: ReactNode; children: ReactElement; side?: "top" | "right" | "bottom" | "left" }) {
  return (
    <Primitive.Provider delayDuration={300}>
      <Primitive.Root>
        <Primitive.Trigger asChild>{children}</Primitive.Trigger>
        <Primitive.Portal>
          <Primitive.Content side={side} sideOffset={6} className="ds-tip">{content}</Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
    </Primitive.Provider>
  );
}
