// Routes console output of a renderer bundle (UI shell, stream views) to electron-log.
import log from 'electron-log/renderer';

Object.assign(console, log.functions);

export default log;
