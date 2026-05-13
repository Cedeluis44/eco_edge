type LogLevel = "INFO" | "WARN" | "ERROR";

function write(level: LogLevel, message: string, meta?: unknown): void {
  const timestamp = new Date().toISOString();

  if (meta === undefined) {
    console.log(`[${timestamp}] [${level}] ${message}`);
    return;
  }

  console.log(`[${timestamp}] [${level}] ${message}`, meta);
}

export const logger = {
  info: (message: string, meta?: unknown) => write("INFO", message, meta),
  warn: (message: string, meta?: unknown) => write("WARN", message, meta),
  error: (message: string, meta?: unknown) => write("ERROR", message, meta)
};