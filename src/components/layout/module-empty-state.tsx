import Link from "next/link";
import { ArrowLeft, UserCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface ModuleEmptyStateProps {
  title: string;
  phaseLabel: string;
  description: string;
  plannedCapabilities: readonly string[];
  icon: React.ReactNode;
}

export function ModuleEmptyState({
  title,
  phaseLabel,
  description,
  plannedCapabilities,
  icon,
}: ModuleEmptyStateProps) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
        <div className="flex size-12 items-center justify-center rounded-lg border border-border bg-surface-subtle text-foreground">
          {icon}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <h2 className="text-lg font-semibold text-foreground">{title}</h2>
          <Badge variant="neutral">{phaseLabel}</Badge>
        </div>

        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>

        <ul className="mt-5 w-full max-w-lg space-y-2 text-left text-xs text-muted-foreground">
          {plannedCapabilities.map((item) => (
            <li
              key={item}
              className="rounded-md border border-border bg-surface-subtle/50 px-3.5 py-2.5"
            >
              {item}
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/profile"
            className={buttonVariants({ variant: "default", size: "default" })}
          >
            <UserCircle className="size-4" />
            <span>Go to My Profile</span>
          </Link>
          <Link
            href="/dashboard"
            className={buttonVariants({ variant: "outline", size: "default" })}
          >
            <ArrowLeft className="size-4" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
