import { DropdownMenu as Primitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
export const Menu = Primitive.Root;
export const MenuTrigger = Primitive.Trigger;
export function MenuContent({ className, sideOffset = 6, align = "start", ...props }: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content sideOffset={sideOffset} align={align} className={cn("ds-pop ds-menu", className)} {...props} />
    </Primitive.Portal>
  );
}
export function MenuItem({ className, ...props }: ComponentProps<typeof Primitive.Item>) {
  return <Primitive.Item className={cn("ds-menu-item", className)} {...props} />;
}
