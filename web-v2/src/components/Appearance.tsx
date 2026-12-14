import { useLayoutEffect, useMemo, useState } from "react";
import { useI18n } from "../i18n";

const themes = ["paper", "night", "system"] as const;
const densities = ["large", "standard", "compact"] as const;
const key = "bmanga.appearance.v1";
type Appearance = { theme: typeof themes[number]; density: typeof densities[number] };

function readAppearance(): Appearance {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (themes.includes(saved?.theme) && densities.includes(saved?.density)) return saved;
  } catch { /* Storage may be denied. */ }
  return { theme: "paper", density: "standard" };
}

function apply({ theme, density }: Appearance) {
  const dark = theme === "night" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "night" : "paper";
  document.documentElement.dataset.density = density;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#141c19" : "#f3eee4");
}

apply(readAppearance());

export function useAppearance() {
  const [value, setValue] = useState(readAppearance);
  useLayoutEffect(() => {
    const system = matchMedia("(prefers-color-scheme: dark)");
    const refresh = () => apply(value);
    const sync = (event: StorageEvent) => {
      if (!event.key || event.key === key) setValue(readAppearance());
    };
    refresh();
    system.addEventListener("change", refresh);
    window.addEventListener("storage", sync);
    return () => {
      system.removeEventListener("change", refresh);
      window.removeEventListener("storage", sync);
    };
  }, [value]);
  return useMemo(() => ({ value, update: (change: Partial<Appearance>) => {
    const appearance = { ...value, ...change };
    setValue(appearance);
    try { localStorage.setItem(key, JSON.stringify(appearance)); } catch { /* Session only. */ }
  } }), [value]);
}

export function AppearanceControl({ value, update }: ReturnType<typeof useAppearance>) {
  const { tr } = useI18n();
  const themeLabels = [tr("纸色", "Paper", "紙色"), tr("夜间", "Night", "夜間"), tr("跟随系统", "System", "システム")];
  const sizes = [tr("大图", "Large", "大きめ"), tr("标准", "Standard", "標準"), tr("紧凑", "Compact", "コンパクト")];
  return <section className="settings-reader-card appearance">
    <span>{tr("书库外观", "LIBRARY APPEARANCE", "本棚の外観")}</span>
    <h2 id="theme-title">{tr("界面配色", "Theme", "テーマ")}</h2>
    <div role="group" aria-labelledby="theme-title" className="swatches">
      {themes.map((theme, i) => <button key={theme} type="button" aria-pressed={value.theme === theme}
        onClick={() => update({ theme })}><i data-palette={theme} />{themeLabels[i]}</button>)}
    </div>
    <h2 id="density-title">{tr("封面密度", "Cover size", "表紙のサイズ")}</h2>
    <div role="group" aria-labelledby="density-title" className="swatches">
      {densities.map((density, i) => <button key={density} type="button" aria-pressed={value.density === density}
        onClick={() => update({ density })}><i className="spines" style={{ backgroundSize: (12 - i * 3) + "px 100%" }} />{sizes[i]}</button>)}
    </div>
  </section>;
}
