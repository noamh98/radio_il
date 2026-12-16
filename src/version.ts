declare const __APP_VERSION__: string
declare const __APP_COMMIT__: string
declare const __APP_BUILD_DATE__: string

/** Set at build time by vite.config.ts. Tests have no build: fall back to placeholders. */
export const appVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'
export const appCommit = typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : 'dev'
export const appBuildDate = typeof __APP_BUILD_DATE__ === 'string' ? __APP_BUILD_DATE__ : ''

/** One line for the screen and for the check report, e.g. "1.0.0 · c1762f8 · 16.12.2026". */
export const versionLine = [appVersion, appCommit, appBuildDate].filter(Boolean).join(' · ')
