interface ChipOption {
  value: string;
  label: string;
  hint?: string;
}

interface ChipGroupProps {
  legend: string;
  options: readonly ChipOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
  allowClear?: boolean;
  clearLabel?: string;
  name: string;
  hint?: string;
}

export function ChipGroup({
  legend,
  options,
  selected,
  onChange,
  multiple = true,
  allowClear = true,
  clearLabel = "不限 / 全部",
  name,
  hint
}: ChipGroupProps) {
  function toggle(value: string) {
    if (!multiple) {
      onChange(selected[0] === value ? [] : [value]);
      return;
    }
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  }

  return (
    <fieldset className="chip-field" data-testid={"chip-" + name}>
      <legend>{legend}</legend>
      {hint ? <p className="field-hint">{hint}</p> : null}
      <div className="chip-row">
        {allowClear ? (
          <button
            type="button"
            className={"chip chip-clear" + (selected.length === 0 ? " is-active" : "")}
            aria-pressed={selected.length === 0}
            onClick={() => onChange([])}
          >
            {clearLabel}
          </button>
        ) : null}
        {options.map((option) => {
          const active = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              className={"chip" + (active ? " is-active" : "")}
              aria-pressed={active}
              title={option.hint}
              onClick={() => toggle(option.value)}
            >
              <span>{option.label}</span>
              {option.hint ? <span className="chip-hint">{option.hint}</span> : null}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
