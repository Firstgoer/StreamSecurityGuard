import * as webpack from 'webpack';
import type { Configuration } from 'webpack';

import { rules } from './webpack.rules';
import { plugins } from './webpack.plugins';
import { minimizer } from './webpack.minimizer';
import { ContentSecurityPolicyPlugin } from './webpack.csp';

// Electron >= 45 sandboxed preloads can only require('electron'); the `events` polyfill is gone.
// Electron Forge (7 and 8) still marks `events` as external for preloads, so the dev-server
// client's require('events') throws and the whole preload fails to load (blank window, no
// window.electronAPI). Forge's externals rule matches the dependency's request string, so this
// rewrites it (before externals are checked) to the npm `events` package, which then gets bundled.
const EVENTS_POLYFILL = require.resolve('events/');
class BundleEventsPolyfill {
  apply(compiler: webpack.Compiler) {
    compiler.hooks.normalModuleFactory.tap('BundleEventsPolyfill', (nmf) => {
      nmf.hooks.beforeResolve.tap('BundleEventsPolyfill', (data) => {
        if (data.request !== 'events') return;
        data.request = EVENTS_POLYFILL;
        for (const dep of data.dependencies) {
          if ((dep as { request?: string }).request === 'events') (dep as { request?: string }).request = EVENTS_POLYFILL;
        }
      });
    });
  }
}

const cssRule = {
  test: /\.css$/,
  use: [{ loader: 'style-loader' }, { loader: 'css-loader' }],
};

export const rendererConfig: Configuration = {
  module: {
    // Copy, not push: `rules` is shared with the main-process config.
    rules: [...rules, cssRule],
  },
  plugins: [
    ...plugins,
    new BundleEventsPolyfill(),
    new ContentSecurityPolicyPlugin(),
  ],
  optimization: { minimizer },
  resolve: {
    extensions: ['.js', '.ts', '.jsx', '.tsx', '.css'],
  },
};
