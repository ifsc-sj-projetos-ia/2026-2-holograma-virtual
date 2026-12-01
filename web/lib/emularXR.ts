/**
 * SÓ EM DESENVOLVIMENTO (`/ar?emular=1`): instala um celular AR emulado (IWER, da Meta) no
 * lugar do WebXR, para testar a sessão no Chrome do PC — cena, mesa, fundo VR e tela
 * dividida. Não emula a câmera (as mãos continuam precisando de um celular de verdade).
 * O dispositivo fica em `window.__xr` para mover a "cabeça" pelo console.
 */
export async function instalarEmulador(): Promise<void> {
  const { XRDevice } = await import("iwer");
  const celular = {
    name: "Celular AR emulado",
    controllerConfig: undefined,
    supportedSessionModes: ["inline", "immersive-ar"] as XRSessionMode[],
    supportedFeatures: ["viewer", "local", "local-floor", "anchors", "hit-test", "dom-overlay"] as never[],
    supportedFrameRates: [30],
    isSystemKeyboardSupported: false,
    internalNominalFrameRate: 30,
    environmentBlendModes: { "immersive-ar": "alpha-blend" as XREnvironmentBlendMode },
    interactionMode: "screen-space" as XRInteractionMode,
    userAgent: navigator.userAgent,
  };
  const dispositivo = new XRDevice(celular as never, { stereoEnabled: false });
  dispositivo.installRuntime({ forceInstall: true });
  (window as unknown as { __xr: unknown }).__xr = dispositivo;
}
