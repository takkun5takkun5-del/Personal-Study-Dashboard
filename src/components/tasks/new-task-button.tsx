"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { cn } from "@/lib/utils";

export function NewTaskButton({
  initialDate,
  initialStartTime,
  label = "予定を追加",
  variant = "primary",
  size = "md",
  className,
  showIcon = true,
}: {
  initialDate?: string;
  initialStartTime?: string;
  label?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  showIcon?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={cn(className)}
        onClick={() => setOpen(true)}
      >
        {showIcon ? <Plus className="size-4" /> : null}
        {label}
      </Button>
      <TaskDialog
        open={open}
        onClose={() => setOpen(false)}
        initialDate={initialDate}
        initialStartTime={initialStartTime}
      />
    </>
  );
}
