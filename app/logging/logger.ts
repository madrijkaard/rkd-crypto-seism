export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

function stamp(): string {
  return new Date().toISOString();
}

export const consoleLogger: Logger = {
  info: (m) => console.log(`[${stamp()}] [INFO] ${m}`),
  warn: (m) => console.warn(`[${stamp()}] [AVISO] ${m}`),
  error: (m) => console.error(`[${stamp()}] [ERRO] ${m}`),
};
