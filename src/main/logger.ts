import { app } from 'electron';
import log from 'electron-log/main';

log.initialize();

if (!app.isPackaged) {
  log.transports.file.level = false;
}

Object.assign(console, log.functions);

export default log;
