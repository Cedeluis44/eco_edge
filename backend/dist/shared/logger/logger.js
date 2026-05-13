"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = void 0;
function write(level, message, meta) {
    const timestamp = new Date().toISOString();
    if (meta === undefined) {
        console.log(`[${timestamp}] [${level}] ${message}`);
        return;
    }
    console.log(`[${timestamp}] [${level}] ${message}`, meta);
}
exports.logger = {
    info: (message, meta) => write("INFO", message, meta),
    warn: (message, meta) => write("WARN", message, meta),
    error: (message, meta) => write("ERROR", message, meta)
};
