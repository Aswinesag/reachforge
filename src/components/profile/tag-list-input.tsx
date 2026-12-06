"use client";

import * as React from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface TagListInputProps {
  id: string;
  label: string;
  placeholder: string;
  values: string[];
  onChange: (nextValues: string[]) => void;
  suggestions?: readonly string[];
  helperText?: string;
}

export function TagListInput({
  id,
  label,
  placeholder,
  values,
  onChange,
  suggestions,
  helperText,
}: TagListInputProps) {
  const [draft, setDraft] = React.useState("");

  const addValue = (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    const exists = values.some(
      (item) => item.toLowerCase() === trimmed.toLowerCase()
    );
    if (!exists) {
      onChange([...values, trimmed]);
    }
    setDraft("");
  };

  const removeValue = (target: string) => {
    onChange(values.filter((item) => item !== target));
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addValue(draft);
    }
  };

  const availableSuggestions = suggestions?.filter(
    (suggestion) =>
      !values.some((item) => item.toLowerCase() === suggestion.toLowerCase())
  );

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />
        <Button
          type="button"
          variant="outline"
          size="default"
          onClick={() => addValue(draft)}
          disabled={draft.trim().length === 0}
          className="h-9 shrink-0 px-3"
        >
          <Plus className="size-3.5" />
          <span>Add</span>
        </Button>
      </div>

      {helperText && (
        <p className="text-[11px] text-muted-foreground">{helperText}</p>
      )}

      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {values.map((value) => (
            <span
              key={value}
              className="inline-flex items-center gap-1 rounded-lg border border-white/14 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-foreground"
            >
              <span>{value}</span>
              <button
                type="button"
                aria-label={`Remove ${value}`}
                onClick={() => removeValue(value)}
                className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {availableSuggestions && availableSuggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] text-muted-foreground">Quick add:</span>
          {availableSuggestions.slice(0, 6).map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => addValue(suggestion)}
              className="rounded-lg border border-dashed border-white/15 bg-white/[0.03] px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/45 hover:text-foreground"
            >
              + {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
