import log from 'electron-log/renderer';

Object.assign(console, log.functions);

export default log;
