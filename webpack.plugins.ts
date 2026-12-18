import * as webpack from 'webpack';
import * as dotenv from 'dotenv';
import * as path from 'path';
import ForkTsCheckerWebpackPlugin from 'fork-ts-checker-webpack-plugin';

const envFile = dotenv.config({ path: path.resolve(__dirname, '.env') }).parsed ?? {};
// Only public values belong here: everything defined is inlined into the shipped bundle.
const ENV_VARS = ['TWITCH_CLIENT_ID'] as const;
const defined = Object.fromEntries(
  ENV_VARS.map(k => [`process.env.${k}`, JSON.stringify(envFile[k] ?? process.env[k] ?? '')])
);

export const plugins = [
  new ForkTsCheckerWebpackPlugin({
    logger: 'webpack-infrastructure',
  }),
  new webpack.DefinePlugin(defined),
];
