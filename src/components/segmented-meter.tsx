import clsx from "clsx";

const SEGMENTS = 20;

/** How many segments to fill. Only nothing looks empty, and only reaching the maximum looks full. */
function countFilled(value: number, max: number) {
  if (value <= 0) return 0;
  if (value >= max) return SEGMENTS;
  return Math.min(SEGMENTS - 1, Math.max(1, Math.round((value / max) * SEGMENTS)));
}

type SegmentedMeterProps = {
  label: string;
  value: number;
  /** More than zero. The value may go past it. */
  max: number;
  /** The value in words, such as "18 of 24". */
  valueText: string;
};

/** Progress towards a known amount, as a row of segments with its value in words. */
export function SegmentedMeter({ label, value, max, valueText }: SegmentedMeterProps) {
  const filled = countFilled(value, max);

  return (
    <div className="flex flex-col gap-3">
      <div aria-hidden className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span>{label}</span>
        <span className="font-display text-2xl font-medium">{valueText}</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(max, Math.max(0, value))}
        aria-valuetext={valueText}
        className="flex h-12 gap-1"
      >
        {Array.from({ length: SEGMENTS }, (_, index) => (
          <span
            key={index}
            className={clsx(
              "flex-1 rounded-segment",
              index < filled ? "bg-meter" : "bg-current/15",
            )}
          />
        ))}
      </div>
    </div>
  );
}
