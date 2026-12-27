import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

const control =
  "w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary";

type Common = { label: string; value: string; onChange: (value: string) => void };

export function TextField({
  label,
  value,
  onChange,
  ...props
}: Common & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</span>
      <input
        {...props}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={control}
      />
    </label>
  );
}

export function TextAreaField({
  label,
  value,
  onChange,
  ...props
}: Common & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</span>
      <textarea
        {...props}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${control} leading-6`}
      />
    </label>
  );
}

const SEPARATORS = {
  lines: { join: "\n", split: /\n/ },
  commas: { join: ", ", split: /,|\n/ },
};

/** Edits a list as text. The raw text is kept locally so a trailing comma can be typed. */
export function ListField({
  label,
  items,
  onChange,
  by,
}: {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  by: keyof typeof SEPARATORS;
}) {
  const [raw, setRaw] = useState(() => items.join(SEPARATORS[by].join));
  const change = (text: string) => {
    setRaw(text);
    onChange(
      text
        .split(SEPARATORS[by].split)
        .map((item) => item.trim())
        .filter(Boolean),
    );
  };
  return by === "lines" ? (
    <TextAreaField label={label} value={raw} onChange={change} rows={4} />
  ) : (
    <TextField label={label} value={raw} onChange={change} />
  );
}

type FieldSpec<T> = {
  key: keyof T & string;
  label: string;
  type?: "text" | "area" | "lines" | "commas";
};

/** An editable list of records such as jobs, projects or degrees. */
export function RepeatedFields<T extends Record<string, string | string[]>>({
  title,
  itemName,
  items,
  onChange,
  empty,
  fields,
}: {
  title: string;
  itemName: string;
  items: T[];
  onChange: (items: T[]) => void;
  empty: T;
  fields: FieldSpec<T>[];
}) {
  // Stable keys, so removing an entry does not move typed text into its neighbour.
  const [keys, setKeys] = useState(() => items.map(() => crypto.randomUUID()));
  const set = (index: number, key: string, value: string | string[]) =>
    onChange(items.map((item, i) => (i === index ? { ...item, [key]: value } : item)));
  return (
    <fieldset className="space-y-3 border-t border-border pt-4">
      <legend className="float-left text-sm font-semibold">{title}</legend>
      <button
        type="button"
        onClick={() => {
          setKeys([...keys, crypto.randomUUID()]);
          onChange([...items, empty]);
        }}
        className="float-right inline-flex items-center gap-1 text-xs text-primary hover:underline"
      >
        <Plus className="h-3.5 w-3.5" /> Add {itemName}
      </button>
      <div className="clear-both" />
      {items.map((item, index) => (
        <div
          key={keys[index]}
          role="group"
          aria-label={`${itemName} ${index + 1}`}
          className="space-y-3 rounded-md border border-border bg-background p-3"
        >
          {fields.map(({ key, label, type = "text" }) => {
            const value = item[key];
            if (Array.isArray(value))
              return (
                <ListField
                  key={key}
                  label={label}
                  items={value}
                  by={type === "lines" ? "lines" : "commas"}
                  onChange={(next) => set(index, key, next)}
                />
              );
            const Field = type === "area" ? TextAreaField : TextField;
            return (
              <Field
                key={key}
                label={label}
                value={value}
                onChange={(next) => set(index, key, next)}
              />
            );
          })}
          <button
            type="button"
            onClick={() => {
              setKeys(keys.filter((_, i) => i !== index));
              onChange(items.filter((_, i) => i !== index));
            }}
            className="inline-flex items-center gap-1 text-xs text-destructive hover:underline"
          >
            <Trash2 className="h-3.5 w-3.5" /> Remove {itemName}
          </button>
        </div>
      ))}
    </fieldset>
  );
}
