/**
 * Leitura em voz alta das informações (Web Speech API, voz do próprio aparelho, sem servidor).
 * Celulares só liberam a fala depois de um toque: `desbloquearVoz` é chamada no botão de
 * iniciar. Sem voz em português (ou sem a API), o cartão continua funcionando sozinho.
 */
export function vozDisponivel(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function vozPortugues(): SpeechSynthesisVoice | undefined {
  const vozes = speechSynthesis.getVoices();
  return vozes.find((v) => v.lang === "pt-BR") ?? vozes.find((v) => v.lang.startsWith("pt"));
}

/** Chamar DENTRO de um toque (fala uma frase vazia para o navegador liberar a voz). */
export function desbloquearVoz(): void {
  if (!vozDisponivel()) return;
  const u = new SpeechSynthesisUtterance("");
  u.volume = 0;
  speechSynthesis.speak(u);
}

/** Fala o texto, interrompendo a fala anterior. */
export function falar(texto: string): void {
  if (!vozDisponivel()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = "pt-BR";
  const voz = vozPortugues();
  if (voz) u.voice = voz;
  u.rate = 1.02;
  speechSynthesis.speak(u);
}

export function calar(): void {
  if (vozDisponivel()) speechSynthesis.cancel();
}
