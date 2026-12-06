"use client";

import { CheckCircle2, CircleDot, Circle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { ProfileCompletionReport } from "@/services/candidate/candidate.service";

interface ProfileCompletionPanelProps {
  completion: ProfileCompletionReport;
}

export function ProfileCompletionPanel({
  completion,
}: ProfileCompletionPanelProps) {
  return (
    <Card className="glass-elevated lg:sticky lg:top-20">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="font-editorial text-lg font-medium">
            Profile Completion
          </CardTitle>
          <span className="tabular-metrics font-mono text-sm font-semibold text-[#f59e56]">
            {completion.percentage}%
          </span>
        </div>
        <CardDescription>
          Live completion score based only on fields currently entered.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <Progress
          value={completion.percentage}
          label="Candidate profile completion"
        />

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {completion.completedSectionsCount} / {completion.totalSectionsCount}{" "}
            sections complete
          </span>
          <span className="font-mono">
            {completion.earnedPoints}/{completion.totalPoints} pts
          </span>
        </div>

        <div className="space-y-3 border-t border-border pt-3">
          {completion.sections.map((section) => (
            <div key={section.id} className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  {section.status === "complete" ? (
                    <CheckCircle2 className="size-3.5 text-status-verified-fg" />
                  ) : section.status === "partial" ? (
                    <CircleDot className="size-3.5 text-status-inferred-fg" />
                  ) : (
                    <Circle className="size-3.5 text-muted-foreground" />
                  )}
                  <span>{section.label}</span>
                </span>
                <Badge
                  variant={
                    section.status === "complete"
                      ? "verified"
                      : section.status === "partial"
                        ? "inferred"
                        : "neutral"
                  }
                >
                  {section.earnedPoints}/{section.maxPoints}
                </Badge>
              </div>

              {section.missingItems.length > 0 && (
                <ul className="space-y-0.5 pl-5 text-[11px] text-muted-foreground">
                  {section.missingItems.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
