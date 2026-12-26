export function RangeSliderField({
  label,
  value,
  min,
  max,
  step,
  onChange,
  displayValue,
  minLabel,
  maxLabel,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  displayValue?: string
  minLabel?: string
  maxLabel?: string
}) {
  return (
    <label className="field range-field">
      <span className="field-heading">
        <span className="field-label">{label}</span>
        <span className="field-value" aria-hidden="true">
          {displayValue ?? value}
        </span>
      </span>
      <input
        className="field-range-input"
        type="range"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
      <span className="range-scale" aria-hidden="true">
        <span>{minLabel ?? min}</span>
        <span>{maxLabel ?? max}</span>
      </span>
    </label>
  )
}
