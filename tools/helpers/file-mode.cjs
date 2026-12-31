"use strict"

// Windows exposes only the read-only attribute through chmod/stat.
module.exports = function fileMode(mode) {
    if (process.platform !== "win32") return mode
    return mode & 0o200 ? 0o666 : 0o444
}
