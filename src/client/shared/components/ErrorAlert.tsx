import { CircleAlert, X } from "lucide-react";
import {
  Alert,
  AlertAction,
  AlertDescription,
} from "~/client/shared/components/ui/alert";
import { Button } from "~/client/shared/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/client/shared/components/ui/tooltip";
import { useDictionary } from "~/client/shared/hooks/useDictionary";

export function ErrorAlert({
  className,
  message,
  onDismiss,
}: {
  className: string;
  message?: string;
  onDismiss: () => void;
}) {
  const { common } = useDictionary();
  if (!message) return null;

  return (
    <Alert className={className} variant="destructive">
      <CircleAlert />
      <AlertDescription>{message}</AlertDescription>
      <AlertAction>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label={common.dismiss}
                onClick={onDismiss}
                size="icon-sm"
                type="button"
                variant="ghost"
              />
            }
          >
            <X />
          </TooltipTrigger>
          <TooltipContent>{common.dismiss}</TooltipContent>
        </Tooltip>
      </AlertAction>
    </Alert>
  );
}
