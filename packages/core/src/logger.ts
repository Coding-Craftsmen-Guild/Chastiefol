export type LogLevel = "debug" | "info" | "warn" | "error";
const ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

export interface Logger {
  debug(msg: string): void;
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
}

export function createLogger(
  level: LogLevel = "info",
  sink: (line: string) => void = (l) => process.stderr.write(l + "\n"),
): Logger {
  const at = (lvl: LogLevel, msg: string) => {
    if (ORDER[lvl] >= ORDER[level]) sink(`[${lvl}] ${msg}`);
  };
  return {
    debug: (m) => at("debug", m),
    info: (m) => at("info", m),
    warn: (m) => at("warn", m),
    error: (m) => at("error", m),
  };
}
