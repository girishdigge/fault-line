import { Check, Minus } from "lucide-react";
import { Checkbox as Primitive } from "radix-ui";
import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
export interface CheckboxProps extends Omit<ComponentProps<typeof Primitive.Root>, "children"> {
  /** Visible label. Omit only when aria-label is given. */
  label?: string;
}
export function Checkbox({ label, className, id, disabled, ...props }: CheckboxProps) {
  const auto = useId();
  const cid = id ?? auto;
  const box = (
    <Primitive.Root id={cid} disabled={disabled} className={cn("ds-checkbox", className)} {...props}>
      <Primitive.Indicator>{props.checked === "indeterminate" ? <Minus aria-hidden="true" size={12} /> : <Check aria-hidden="true" size={12} />}</Primitive.Indicator>
    </Primitive.Root>
  );
  if (!label) return box;
  return (
    <label htmlFor={cid} className="ds-check" data-disabled={disabled ? "true" : undefined}>
      {box}
      {label}
    </label>
  );
}
