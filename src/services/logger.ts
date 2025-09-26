import pino from 'pino';

let instance: pino.Logger | undefined;

export function getLogger() {
  if (!instance) {
    const level = process.env.LOG_LEVEL || 'info';
    const name = process.env.APP_NAME || 'AT-Contract-API';
    const stage = process.env.STAGE || 'dev';
    instance = pino({
      level,
      base: { service: name, stage },
    });
  }
  return instance;
}
