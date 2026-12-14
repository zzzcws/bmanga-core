import { Component, type ReactNode } from "react";
import { readStoredLocale } from "../lib/locale";

const recovery = {
  "zh-CN": ["页面遇到异常", "可能刚完成版本更新，或网络短暂中断。请重新加载页面。", "重新加载页面", "返回书库首页"],
  en: ["We couldn’t display this page", "An update or interrupted connection may have affected the page. Please reload.", "Reload page", "Library home"],
  ja: ["ページを表示できません", "更新または一時的な通信の中断が原因かもしれません。再読み込みしてください。", "再読み込み", "本棚のホームへ"],
};

export class RootErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch() {
    for (const node of [document.documentElement, document.body]) {
      for (const key of ["overflow", "position", "top", "left", "width"]) node.style.removeProperty(key);
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const [title, message, reload, home] = recovery[readStoredLocale()];
    return <main className="recovery" role="alert">
      <span className="eyebrow">bmanga</span><h1>{title}</h1><p>{message}</p>
      <button type="button" autoFocus onClick={() => window.location.reload()}>{reload}</button>
      <a href="/v2/">{home}</a>
    </main>;
  }
}

// Evaluate detail selectors below the region boundary, not in App's render.
export function DetailContent({ children }: { children: () => ReactNode }) {
  return children();
}
