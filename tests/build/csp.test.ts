import { readFileSync } from 'fs';
import { join } from 'path';
import HtmlWebpackPlugin from 'html-webpack-plugin';
import { applyCspMarkers, CSP_POLICIES, ContentSecurityPolicyPlugin } from '../../webpack.csp';

jest.mock('html-webpack-plugin', () => ({ __esModule: true, default: { getHooks: jest.fn() } }));

const page = (marker: string) => `<head>\n  <meta charset="UTF-8" />\n  ${marker}\n</head>`;

describe('Content-Security-Policy', () => {
  test('production replaces the marker with a meta tag', () => {
    const html = applyCspMarkers(page('<!-- CSP:ui -->'), true);
    expect(html).toContain(`<meta http-equiv="Content-Security-Policy" content="${CSP_POLICIES.ui}" />`);
    expect(html).not.toContain('CSP:ui');
  });

  test('development drops the marker (the dev server sends its own, looser header)', () => {
    const html = applyCspMarkers(page('<!-- CSP:stream -->'), false);
    expect(html).not.toContain('Content-Security-Policy');
    expect(html).not.toContain('CSP:');
  });

  test('an unknown policy name fails the build', () => {
    expect(() => applyCspMarkers('<!-- CSP:nope -->', true)).toThrow('Unknown CSP policy "nope"');
  });

  test('no page may run inline or eval\'d script', () => {
    for (const p of Object.values(CSP_POLICIES)) {
      expect(p.split('; ').find(d => d.startsWith('script-src'))).toBe("script-src 'self'");
      expect(p).toContain("object-src 'none'");
    }
  });

  test('the stream view can play MSE (blob:) video; the UI can show Twitch avatars and live previews', () => {
    expect(CSP_POLICIES.stream).toContain("media-src 'self' blob: data:");
    // Avatars and Helix thumbnail_url previews both come from static-cdn.jtvnw.net.
    expect(CSP_POLICIES.ui.split('; ').find(d => d.startsWith('img-src'))).toBe("img-src 'self' data: https://static-cdn.jtvnw.net");
  });

  test.each([['src/index.html', 'ui'], ['src/stream-view/index.html', 'stream']])('%s carries the %s marker', (file, name) => {
    const html = readFileSync(join(__dirname, '../..', file), 'utf8');
    expect(html).toContain(`<!-- CSP:${name} -->`);
  });

  test.each([['production', true], ['development', false]])('the plugin rewrites emitted pages (%s)', (mode, production) => {
    type Emit = (d: { html: string }) => { html: string };
    let onCompilation: (c: unknown) => void = () => undefined;
    let onEmit: Emit = d => d;
    (HtmlWebpackPlugin.getHooks as jest.Mock).mockReturnValue({ afterTemplateExecution: { tap: (_n: string, fn: Emit) => { onEmit = fn; } } });
    const compiler = { options: { mode }, hooks: { compilation: { tap: (_n: string, fn: typeof onCompilation) => { onCompilation = fn; } } } };
    new ContentSecurityPolicyPlugin().apply(compiler as never);
    onCompilation({});
    expect(onEmit({ html: page('<!-- CSP:ui -->') }).html.includes('Content-Security-Policy')).toBe(production);
  });
});
