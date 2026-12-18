import TerserPlugin from 'terser-webpack-plugin';

// webpack >= 5.114 replaced terser with its own JS minifier by default, and that minifier
// breaks react-dom: the packaged UI rendered an empty <div id="root"> with no error at all
// (dev builds are unminified, so `npm start` looked fine). Pin terser explicitly for every
// bundle. Re-check with a packaged build (`npm run package`) before removing this.
export const minimizer = [new TerserPlugin()];
