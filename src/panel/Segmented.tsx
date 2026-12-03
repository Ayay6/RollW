import { motion } from "motion/react";
import { useId } from "react";

/** A single-choice control: one option is always selected, the highlight slides between them. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; title?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div role="radiogroup" className="flex rounded-lg bg-ink/[0.07] p-[2px]">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`relative flex-1 rounded-md px-2 py-[3px] text-[11.5px] transition-colors ${on ? "font-medium text-ink" : "text-mute hover:text-ink"}`}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-md bg-paper shadow-[0_1px_2px_rgba(0,0,0,0.12)]"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
