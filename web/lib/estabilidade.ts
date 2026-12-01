import type { Gesto } from "./tipos";

/**
 * Evita que um único quadro errado dispare uma ação (soltar o objeto, por exemplo).
 * O gesto estável só muda quando o novo gesto aparece em `minimo` dos últimos
 * `janela` quadros.
 */
export class FiltroGesto {
  private historico: Gesto[] = [];
  private atual: Gesto = "OUTRO";

  constructor(private janela = 5, private minimo = 3) {}

  atualizar(g: Gesto): Gesto {
    this.historico.push(g);
    if (this.historico.length > this.janela) this.historico.shift();
    const contagem = new Map<Gesto, number>();
    for (const h of this.historico) contagem.set(h, (contagem.get(h) ?? 0) + 1);
    let lider: Gesto = this.atual;
    let max = 0;
    for (const [k, v] of contagem) if (v > max) [lider, max] = [k, v];
    if (lider !== this.atual && max >= this.minimo) this.atual = lider;
    return this.atual;
  }

  get gesto(): Gesto {
    return this.atual;
  }

  reiniciar(): void {
    this.historico = [];
    this.atual = "OUTRO";
  }
}
