// A compiled executable's modules live in its embedded file system, bundled into the main
// entry point (src/main.ts). Its embedded paths are relative to src/.
export const isCompiled = import.meta.dir.startsWith('/$bunfs/');
