// The compiled program and the small in-memory folder it reads its project from. Used by the page and by test.mjs.
import { WASI, File, OpenFile, PreopenDirectory, ConsoleStdout } from './wasi/index.js';

export async function start(module) {
  const line = ConsoleStdout.lineBuffered((message) => console.error(message));
  const wasi = new WASI([], [], [new OpenFile(new File([])), line, line, new PreopenDirectory('/', new Map())], { debug: false });
  // This disk has no links, and the C library reads "not supported" as a broken path.
  wasi.wasiImport.path_readlink = () => 28; // EINVAL: not a link
  const { exports } = await WebAssembly.instantiate(module, { wasi_snapshot_preview1: wasi.wasiImport });
  wasi.initialize({ exports });
  /** Fit `{ title, x, y, u, degree, at, report }`. */
  return (request) => {
    const bytes = new TextEncoder().encode(JSON.stringify(request));
    const at = exports.room(bytes.length);
    new Uint8Array(exports.memory.buffer, at, bytes.length).set(bytes);
    const size = exports.answer();
    const reply = JSON.parse(new TextDecoder().decode(new Uint8Array(exports.memory.buffer, exports.message(), size)));
    if (reply.error) throw new Error(reply.error);
    return reply;
  };
}
