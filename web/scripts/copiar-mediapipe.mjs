// Copia o runtime WASM do MediaPipe para public/, mantendo a versão igual à do pacote npm.
import { cpSync, mkdirSync } from "node:fs";
mkdirSync("public/mediapipe/wasm", { recursive: true });
cpSync("node_modules/@mediapipe/tasks-vision/wasm", "public/mediapipe/wasm", { recursive: true });
console.log("MediaPipe WASM copiado para public/mediapipe/wasm");
