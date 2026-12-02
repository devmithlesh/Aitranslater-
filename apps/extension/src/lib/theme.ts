/**
 * Light / dark / system theme for every extension page (popup, options, side panel, mic page).
 * The choice lives in chrome.storage.local and is applied as <html data-theme="light|dark">;
 * "system" removes the attribute so the OS setting (prefers-color-scheme) decides. See styles/pages.css.
 */
export const THEME_KEY = 'verba.theme';
export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}

export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
}

export async function readTheme(): Promise<Theme> {
  try {
    const value: unknown = (await chrome.storage.local.get(THEME_KEY))[THEME_KEY];
    return isTheme(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

export async function saveTheme(theme: Theme): Promise<void> {
  applyTheme(theme);
  try {
    await chrome.storage.local.set({ [THEME_KEY]: theme });
  } catch {
    // The page still shows the chosen theme until it closes.
  }
}

/** Applies the saved theme now and follows changes made on another Verba page. Call once per page. */
export function startTheme(): void {
  void readTheme().then(applyTheme);
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !(THEME_KEY in changes)) return;
      const next: unknown = changes[THEME_KEY].newValue;
      applyTheme(isTheme(next) ? next : 'system');
    });
  } catch {
    // Outside the extension (tests): nothing to follow.
  }
}
