/**
 * Modo imersivo do Cardboard: tela cheia, paisagem travada e tela sempre ligada.
 *
 * IMPORTANTE: `entrarModoImersivo` precisa ser chamada de forma SÍNCRONA dentro do toque
 * do usuário (antes de qualquer `await`). O navegador só aceita tela cheia enquanto o
 * toque é "recente"; abrir a câmera e carregar o modelo antes consome esse tempo e a
 * tela cheia é recusada — e sem tela cheia o Android não trava a orientação.
 */

type OrientacaoTravavel = ScreenOrientation & { lock?: (o: "landscape") => Promise<void> };
type DocumentoComWebkit = Document & { webkitFullscreenElement?: Element | null };
type ElementoComWebkit = HTMLElement & { webkitRequestFullscreen?: () => void };

export function emTelaCheia(): boolean {
  const d = document as DocumentoComWebkit;
  return !!(d.fullscreenElement ?? d.webkitFullscreenElement);
}

/** Entra em tela cheia e trava em paisagem. Devolve uma promessa que nunca rejeita. */
export function entrarModoImersivo(): Promise<boolean> {
  const el = document.documentElement as ElementoComWebkit;
  const pedido = el.requestFullscreen
    ? el.requestFullscreen({ navigationUI: "hide" })
    : Promise.resolve(el.webkitRequestFullscreen?.()); // Safari antigo
  return pedido
    .then(() => (screen.orientation as OrientacaoTravavel | undefined)?.lock?.("landscape"))
    .then(() => true)
    .catch(() => false); // iPhone não trava a orientação: o aviso "gire o celular" cobre o caso
}

/**
 * Trava a tela na horizontal. Só funciona com a página em tela cheia — numa sessão AR com
 * interface sobreposta (dom-overlay) o Chrome do Android já está em tela cheia. Nunca rejeita.
 */
export function travarHorizontal(elemento?: HTMLElement | null): Promise<boolean> {
  const orientacao = screen.orientation as OrientacaoTravavel | undefined;
  if (!orientacao?.lock) return Promise.resolve(false);
  const travar = () => orientacao.lock!("landscape").then(() => true);
  // 1ª tentativa: direto. 2ª: pondo o elemento em tela cheia antes (alguns navegadores exigem).
  return travar().catch(() =>
    elemento && !document.fullscreenElement
      ? elemento.requestFullscreen().then(travar).catch(() => false)
      : false,
  );
}

/** Mantém a tela acesa (Wake Lock). Devolve uma função que libera. */
export async function manterTelaLigada(): Promise<() => void> {
  try {
    const trava = await navigator.wakeLock?.request("screen");
    return () => void trava?.release().catch(() => undefined);
  } catch {
    return () => undefined;
  }
}
