// Ambiente de scripts do Minecraft: console existe, DOM nao.
declare const console: {
  log(...args: any[]): void;
  warn(...args: any[]): void;
  error(...args: any[]): void;
  info(...args: any[]): void;
};
