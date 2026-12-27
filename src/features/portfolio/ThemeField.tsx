import { THEMES } from "./portfolio.functions";

export type Theme = (typeof THEMES)[number];

export function ThemeField({
  value,
  onChange,
}: {
  value: Theme;
  onChange: (theme: Theme) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Theme</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as Theme)}
        className="w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm capitalize outline-none focus:border-primary"
      >
        {THEMES.map((theme) => (
          <option key={theme} value={theme} className="bg-background">
            {theme}
          </option>
        ))}
      </select>
    </label>
  );
}
