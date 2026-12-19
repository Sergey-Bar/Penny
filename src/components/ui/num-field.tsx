"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Labelled number input for calculators; empty input counts as 0, values clamp to min/max. The typed
 * text is kept while editing, so clearing the field or a partial entry ("1," in Firefox) does not snap it to 0.
 */
export function NumField({
  id,
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 1,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  const clamp = (v: number) => Math.max(min, max === undefined ? v : Math.min(max, v));
  const shown = Number.isFinite(value) ? String(value) : "";
  const [text, setText] = useState(shown);
  const [synced, setSynced] = useState(value);
  // An outside change (reset, preset) replaces the text; the echo of what is being typed does not.
  if (!Object.is(value, synced)) {
    setSynced(value);
    if ((text === "" ? 0 : clamp(Number(text))) !== value) setText(shown);
  }
  return (
    <div className="space-y-1.5">
      <Label htmlFor={`num-${id}`}>{label}</Label>
      <Input
        id={`num-${id}`}
        type="number"
        inputMode="decimal"
        dir="ltr"
        min={min}
        max={max}
        step={step}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          // A partial entry the browser cannot parse yet: wait for a number instead of reporting 0.
          if (e.target.validity.badInput) return;
          const v = e.target.valueAsNumber;
          onChange(Number.isFinite(v) ? clamp(v) : 0);
        }}
        onBlur={() => setText(shown)}
      />
    </div>
  );
}
