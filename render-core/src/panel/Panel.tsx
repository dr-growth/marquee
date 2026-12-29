import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { navKey, copyText } from "../app/browser";
import { toHex } from "../clock/color";
import { withColor, type Settings } from "../settings/model";
import { shareUrl } from "../settings/share";
import {
  activateControl,
  CONTROLS,
  SECTIONS,
  sliderValueAt,
  stepControl,
  type ChoiceControl,
  type ColorControl,
  type Control,
  type SliderControl,
  type ToggleControl,
} from "./controls";

// about.html ships beside the page on the web deploy only (pwa/).
const onWeb = location.protocol.startsWith("http");

type PanelProps = {
  settings: Settings;
  onChange: (settings: Settings) => void;
  onClose?: () => void; // absent when the panel is docked and always open
  shareBase: string;
  docked?: boolean;
};

export const Panel = forwardRef<HTMLElement | null, PanelProps>(function Panel(
  { settings, onChange, onClose, shareBase, docked },
  ref,
) {
  const rootRef = useRef<HTMLElement>(null);
  useImperativeHandle<HTMLElement | null, HTMLElement | null>(ref, () => rootRef.current, []);
  const [share, setShare] = useState<{ copied: boolean; url: string }>();

  useEffect(() => {
    rootRef.current?.querySelector<HTMLElement>("[data-row]")?.focus({ preventScroll: true });
  }, []);

  const runShare = () => {
    const url = shareUrl(shareBase, settings);
    copyText(url).then((copied) => setShare({ copied, url }));
  };

  const activate = (control: Control, row: HTMLElement) => {
    if (control.kind === "action") runShare();
    else if (control.kind === "color") row.querySelector<HTMLInputElement>("input[type=color]")?.click();
    else onChange(activateControl(control, settings));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const key = navKey(event.nativeEvent);
    if (!key) return;
    if (key === "enter" && event.target instanceof HTMLAnchorElement) {
      event.stopPropagation(); // the page-wide key handler would cancel the link
      return;
    }
    if (key === "back") {
      if (!onClose) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const rows = Array.from(rootRef.current?.querySelectorAll<HTMLElement>("[data-row]") ?? []);
    const index = rows.indexOf(document.activeElement as HTMLElement);
    const row = rows[index];
    const control = row ? CONTROLS.get(row.dataset.row ?? "") : undefined;
    if (key === "up" || key === "down") {
      const next = rows[index < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, index + (key === "up" ? -1 : 1)))];
      next?.focus();
      next?.scrollIntoView({ block: "nearest" });
    } else if (!row || !control) {
      rows[0]?.focus();
    } else if (key === "enter") {
      activate(control, row);
    } else {
      onChange(stepControl(control, settings, key === "left" ? -1 : 1));
    }
  };

  return (
    <aside
      ref={rootRef}
      className={docked ? "panel docked" : "panel"}
      aria-label="Customise Marquee"
      onKeyDown={onKeyDown}
    >
      <header className="panel-head">
        <span className="wordmark">MARQUEE</span>
        {onClose && (
          <button type="button" className="close" tabIndex={-1} aria-label="Close" onClick={onClose}>
            <span className="hint">Esc</span>
            <span aria-hidden="true">×</span>
          </button>
        )}
      </header>
      {SECTIONS.map((section) => (
        <section key={section.title}>
          <h2 className="section-title">{section.title}</h2>
          {section.controls
            .filter((control) => control.visible?.(settings) ?? true)
            .map((control) => (
              <ControlRow
                key={control.id}
                control={control}
                settings={settings}
                onChange={onChange}
                onActivate={activate}
                share={control.kind === "action" ? share : undefined}
              />
            ))}
        </section>
      ))}
      {onWeb && !docked && (
        <a className="about-link" href="about.html">
          Why I built this
        </a>
      )}
    </aside>
  );
});

type RowProps = {
  control: Control;
  settings: Settings;
  onChange: (settings: Settings) => void;
  onActivate: (control: Control, row: HTMLElement) => void;
  share?: { copied: boolean; url: string };
};

function ControlRow({ control, settings, onChange, onActivate, share }: RowProps) {
  const common = {
    "data-row": control.id,
    tabIndex: 0,
    className: `row row-${control.kind}`,
  };
  switch (control.kind) {
    case "slider":
      return <SliderRow control={control} settings={settings} onChange={onChange} common={common} />;
    case "choice":
      return <ChoiceRow control={control} settings={settings} onChange={onChange} common={common} />;
    case "toggle":
      return <ToggleRow control={control} settings={settings} onChange={onChange} common={common} />;
    case "color":
      return <ColorRow control={control} settings={settings} onChange={onChange} common={common} />;
    case "action":
      return (
        <div {...common} role="button" onClick={(event) => onActivate(control, event.currentTarget)}>
          <div className="action-label">{control.label}</div>
          {share && (
            <div className="share-status" aria-live="polite">
              <span>{share.copied ? "Copied to clipboard" : "Copy this link"}</span>
              <span className="share-url">{share.url}</span>
            </div>
          )}
        </div>
      );
  }
}

type Common = { "data-row": string; tabIndex: number; className: string };

function Head({ label, value }: { label: string; value?: string }) {
  return (
    <div className="row-head">
      <span className="label">{label}</span>
      {value !== undefined && <span className="value">{value}</span>}
    </div>
  );
}

function SliderRow({ control, settings, onChange, common }: { control: SliderControl; settings: Settings; onChange: (s: Settings) => void; common: Common }) {
  const value = control.get(settings);
  const { min, max } = control.range;
  const fraction = (value - min) / (max - min);
  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const next = sliderValueAt(control, (event.clientX - rect.left) / rect.width);
    if (next !== value) onChange(control.set(settings, next));
  };
  return (
    <div
      {...common}
      role="slider"
      aria-label={control.label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={control.format(value)}
    >
      <Head label={control.label} value={control.format(value)} />
      <div
        className="track"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          fromPointer(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) fromPointer(event);
        }}
      >
        <div className="fill" style={{ width: `${fraction * 100}%` }} />
        <div className="thumb" style={{ left: `${fraction * 100}%` }} />
      </div>
    </div>
  );
}

function ChoiceRow({ control, settings, onChange, common }: { control: ChoiceControl; settings: Settings; onChange: (s: Settings) => void; common: Common }) {
  const current = control.get(settings);
  const swatches = control.options.some((option) => option.swatch);
  return (
    <div {...common} role="radiogroup" aria-label={control.label}>
      <Head label={control.label} value={control.options.find((o) => o.value === current)?.label} />
      <div className={swatches ? "themes" : "segments"}>
        {control.options.map((option) => {
          const colors = option.swatch?.(settings);
          return (
            <button
              key={option.value}
              type="button"
              tabIndex={-1}
              role="radio"
              aria-checked={option.value === current}
              aria-label={option.label}
              className={swatches ? (option.value === "custom" ? "theme custom" : "theme") : "segment"}
              style={colors ? { background: colors.bg, color: colors.lit } : undefined}
              onClick={() => onChange(control.set(settings, option.value))}
            >
              {colors ? "A" : option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ToggleRow({ control, settings, onChange, common }: { control: ToggleControl; settings: Settings; onChange: (s: Settings) => void; common: Common }) {
  const on = control.get(settings);
  return (
    <div {...common} role="switch" aria-checked={on} aria-label={control.label} onClick={() => onChange(control.set(settings, !on))}>
      <div className="row-head">
        <span className="label">{control.label}</span>
        <span className={on ? "switch on" : "switch"} aria-hidden="true" />
      </div>
    </div>
  );
}

function ColorRow({ control, settings, onChange, common }: { control: ColorControl; settings: Settings; onChange: (s: Settings) => void; common: Common }) {
  const current = settings.colors[control.field];
  const palette = control.palette(settings);
  const isDim = control.field === "dim";
  return (
    <div {...common} role="radiogroup" aria-label={control.label}>
      <Head label={control.label} />
      <div className="swatches">
        {palette.map((color) => (
          <button
            key={color}
            type="button"
            tabIndex={-1}
            role="radio"
            aria-checked={control.matches(color, current)}
            aria-label={color}
            className="swatch"
            style={isDim ? { background: settings.colors.bg, color } : { background: color }}
            onClick={() => onChange(withColor(settings, control.field, color))}
          >
            {isDim ? "A" : null}
          </button>
        ))}
        <label
          className={palette.some((color) => control.matches(color, current)) ? "swatch custom" : "swatch custom picked"}
          aria-label={`Pick any ${control.label.toLowerCase()} color`}
        >
          <input
            type="color"
            tabIndex={-1}
            value={toHex(current) ?? "#ffffff"}
            onChange={(event) => onChange(withColor(settings, control.field, event.currentTarget.value))}
          />
        </label>
      </div>
    </div>
  );
}
