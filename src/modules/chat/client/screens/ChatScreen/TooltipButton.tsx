import type { ComponentProps } from "react";
import { Button } from "~/client/shared/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/client/shared/components/ui/tooltip";

type TooltipButtonProps = ComponentProps<typeof Button> & {
  label: string;
};

export function TooltipButton({ label, ...props }: TooltipButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button {...props} aria-label={label} />} />
      <TooltipContent className="border border-border font-mono text-xs shadow-lg">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
