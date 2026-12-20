import type { Compiler } from 'webpack';
import HtmlWebpackPlugin from 'html-webpack-plugin';

/**
 * Content-Security-Policy for the packaged pages, injected as a <meta> tag where the page's HTML
 * has a `<!-- CSP:<name> -->` marker. Only production builds get it: the dev server needs eval
 * and a websocket (Forge's `devContentSecurityPolicy` header covers dev), so there the marker is
 * just removed.
 *
 * - script-src 'self': only the bundled scripts; no inline script, no eval.
 * - style-src 'unsafe-inline': style-loader injects <style> tags.
 * - The stream view plays through MSE (a blob: URL as the video source); hls.js gives caption
 *   <track> elements a `data:,WEBVTT` placeholder source (hence data: in media-src). It runs with
 *   `enableWorker: false`, but a blob: worker is allowed in case that changes. Playlists and
 *   segments come over IPC (PLAYER_FETCH_HLS), so no network origin is needed there.
 * - The UI shows bundled images, Twitch profile images and live previews (Add streams > Following
 *   live: Helix `thumbnail_url`), all from static-cdn.jtvnw.net.
 */
const COMMON = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
];

export const CSP_POLICIES: Record<string, string> = {
  ui: [...COMMON, "img-src 'self' data: https://static-cdn.jtvnw.net"].join('; '),
  stream: [...COMMON, "img-src 'self' data:", "media-src 'self' blob: data:", "worker-src 'self' blob:"].join('; '),
};

const MARKER = /<!--\s*CSP:([\w-]+)\s*-->/g;

/** Replace each CSP marker with its meta tag (production) or drop it (development). */
export function applyCspMarkers(html: string, production: boolean): string {
  return html.replace(MARKER, (_m, name: string) => {
    const policy = CSP_POLICIES[name];
    if (!policy) throw new Error(`Unknown CSP policy "${name}"`);
    return production ? `<meta http-equiv="Content-Security-Policy" content="${policy}" />` : '';
  });
}

/** Webpack plugin: runs applyCspMarkers on every page html-webpack-plugin builds, before it minifies (which strips comments). */
export class ContentSecurityPolicyPlugin {
  apply(compiler: Compiler) {
    const production = compiler.options.mode === 'production';
    compiler.hooks.compilation.tap('ContentSecurityPolicyPlugin', (compilation) => {
      HtmlWebpackPlugin.getHooks(compilation).afterTemplateExecution.tap('ContentSecurityPolicyPlugin', (data) => {
        data.html = applyCspMarkers(data.html, production);
        return data;
      });
    });
  }
}
