import { describe, expect, it } from "vitest";
import { classificadorRegra } from "../classificador";
import { MAPEAMENTO_PC } from "../mapeamento";
import type { ResultadoDeteccao } from "../rastreadorAssincrono";
import { fpsRecente, novaSessao, processarDeteccao } from "../sessaoMaos";
import type { PontoMao, V3 } from "../tipos";
import { ABERTA, maoSintetica, PUNHO } from "./maos";

const REGRA = classificadorRegra();

function deteccao(t: number, maos: { lado: string; pontos: PontoMao[] }[]): ResultadoDeteccao {
  return { t, maos, ms: 10, largura: 640, altura: 480 };
}

/** Mão posicionada na imagem de modo a cair perto da esfera (centro da cena). */
function maoNaEsfera(fechada: boolean): PontoMao[] {
  return maoSintetica({ esticados: fechada ? [false, false, false, false] : [true, true, true, true], cx: 0.5, cy: 0.62 });
}

describe("processarDeteccao", () => {
  it("converte a mão para o mundo e classifica o gesto", () => {
    const s = novaSessao(MAPEAMENTO_PC);
    for (let i = 0; i < 5; i++) processarDeteccao(s, deteccao(i * 50, [{ lado: "Right", pontos: ABERTA() }]), REGRA);
    expect(s.maos).toHaveLength(1);
    expect(s.maos[0].gesto).toBe("ABERTA");
    expect(s.maos[0].pontos).toHaveLength(21);
    expect(s.maos[0].tAnterior).toBe(150);
  });

  it("filtro de gesto: um quadro isolado não troca o gesto", () => {
    const s = novaSessao(MAPEAMENTO_PC);
    for (let i = 0; i < 5; i++) processarDeteccao(s, deteccao(i * 50, [{ lado: "Right", pontos: ABERTA() }]), REGRA);
    processarDeteccao(s, deteccao(300, [{ lado: "Right", pontos: PUNHO() }]), REGRA);
    expect(s.maos[0].gesto).toBe("ABERTA");
  });

  it("duas mãos com o mesmo lado recebem ids diferentes", () => {
    const s = novaSessao(MAPEAMENTO_PC);
    processarDeteccao(s, deteccao(0, [{ lado: "Left", pontos: ABERTA() }, { lado: "Left", pontos: PUNHO() }]), REGRA);
    expect(new Set(s.maos.map((m) => m.id)).size).toBe(2);
  });

  it("aplica a transformação câmera→mundo (giroscópio no Cardboard)", () => {
    const s = novaSessao(MAPEAMENTO_PC);
    const base = novaSessao(MAPEAMENTO_PC);
    s.paraMundo = (v: V3) => [v[0] + 10, v[1], v[2]];
    processarDeteccao(s, deteccao(0, [{ lado: "Right", pontos: ABERTA() }]), REGRA);
    processarDeteccao(base, deteccao(0, [{ lado: "Right", pontos: ABERTA() }]), REGRA);
    expect(s.maos[0].pega[0]).toBeCloseTo(base.maos[0].pega[0] + 10);
  });

  it("pega um objeto ao fechar a mão sobre ele", () => {
    const s = novaSessao(MAPEAMENTO_PC);
    const esfera = s.interacao.objeto("esfera")!;
    // posiciona a esfera onde a mão sintética aparece no mundo
    processarDeteccao(s, deteccao(0, [{ lado: "Right", pontos: maoNaEsfera(false) }]), REGRA);
    esfera.pos = [...s.maos[0].pega] as V3;
    let t = 0;
    for (let i = 0; i < 5; i++) processarDeteccao(s, deteccao((t += 50), [{ lado: "Right", pontos: maoNaEsfera(false) }]), REGRA);
    for (let i = 0; i < 5; i++) processarDeteccao(s, deteccao((t += 50), [{ lado: "Right", pontos: maoNaEsfera(true) }]), REGRA);
    expect(s.maos[0].segurando).toBe("esfera");
  });

  it("segurando, um quadro OUTRO mantém o ponto de pegada na pinça (objeto não vai para trás da mão)", () => {
    const s = novaSessao(MAPEAMENTO_PC);
    const esfera = s.interacao.objeto("esfera")!;
    processarDeteccao(s, deteccao(0, [{ lado: "Right", pontos: maoNaEsfera(false) }]), REGRA);
    esfera.pos = [...s.maos[0].pega] as V3;
    let t = 0;
    for (let i = 0; i < 5; i++) processarDeteccao(s, deteccao((t += 50), [{ lado: "Right", pontos: maoNaEsfera(false) }]), REGRA);
    for (let i = 0; i < 5; i++) processarDeteccao(s, deteccao((t += 50), [{ lado: "Right", pontos: maoNaEsfera(true) }]), REGRA);
    expect(s.maos[0].segurando).toBe("esfera");
    // leituras incertas: mão em "paz" (indicador e médio esticados) → OUTRO pelas regras
    const outro = maoSintetica({ esticados: [true, true, false, false], cx: 0.5, cy: 0.62 });
    for (let i = 0; i < 5; i++) processarDeteccao(s, deteccao((t += 50), [{ lado: "Right", pontos: outro }]), REGRA);
    expect(s.maos[0].gesto).toBe("OUTRO");
    expect(s.maos[0].segurando).toBe("esfera");
    // o ponto de pegada continua sendo a pinça (pontas do polegar e do indicador), não a palma
    const y = (img: number) => (0.5 - img) * MAPEAMENTO_PC.altura + MAPEAMENTO_PC.centroY;
    const yPinca = y((outro[4].y + outro[8].y) / 2);
    const yPalma = y([0, 5, 9, 13, 17].reduce((a, k) => a + outro[k].y, 0) / 5);
    expect(Math.abs(yPinca - yPalma)).toBeGreaterThan(0.1);
    expect(s.maos[0].pega[1]).toBeCloseTo(yPinca, 5);
  });

  it("modo AR: o projetor põe a mão nos pontos dados (câmera real), com a pegada no centro da palma", () => {
    const s = novaSessao(MAPEAMENTO_PC);
    const pontos: V3[] = Array.from({ length: 21 }, (_, k) => [k * 0.01, 1, -0.5]);
    s.projetor = (_pts, forma, t) => (forma && t === 0 ? pontos : null);
    const forma = ABERTA().map((p) => ({ x: p.x * 0.1, y: p.y * 0.1, z: 0 }));
    processarDeteccao(s, { ...deteccao(0, []), maos: [{ lado: "Right", pontos: ABERTA(), mundo: forma }] }, REGRA);
    expect(s.maos[0].pontos).toEqual(pontos);
    const palmaX = [0, 5, 9, 13, 17].reduce((a, k) => a + pontos[k][0], 0) / 5;
    expect(s.maos[0].pega[0]).toBeCloseTo(palmaX);
    // sem a forma real (ou sem câmera daquele quadro) volta ao mapeamento normal
    const base = novaSessao(MAPEAMENTO_PC);
    processarDeteccao(base, deteccao(0, [{ lado: "Right", pontos: ABERTA() }]), REGRA);
    processarDeteccao(s, deteccao(50, [{ lado: "Right", pontos: ABERTA() }]), REGRA);
    expect(s.maos[0].pega[0]).toBeCloseTo(base.maos[0].pega[0]);
  });

  it("pinça geométrica: reconhecida já na primeira leitura (sem esperar o filtro)", () => {
    const s = novaSessao(MAPEAMENTO_PC);
    for (let i = 0; i < 5; i++) processarDeteccao(s, deteccao(i * 50, [{ lado: "Right", pontos: ABERTA() }]), REGRA);
    expect(s.maos[0].gesto).toBe("ABERTA");
    processarDeteccao(s, deteccao(300, [{ lado: "Right", pontos: maoSintetica({ esticados: [true, true, true, true], pinca: true }) }]), REGRA);
    expect(s.maos[0].gesto).toBe("PINCA");
    expect(s.maos[0].forcaPinca).toBe(1);
  });

  it("o modelo dizendo 'pinça' com os dedos afastados não vira pinça", () => {
    const s = novaSessao(MAPEAMENTO_PC);
    const classificaPinca = { fonte: "regra" as const, modelo: null, classificar: () => ({ gesto: "PINCA" as const, confianca: 1 }) };
    for (let i = 0; i < 5; i++) processarDeteccao(s, deteccao(i * 50, [{ lado: "Right", pontos: ABERTA() }]), classificaPinca);
    expect(s.maos[0].gesto).not.toBe("PINCA");
  });

  it("limiares calibrados valem para a sessão", () => {
    const s = novaSessao(MAPEAMENTO_PC);
    s.limiaresPinca = { fechar: 2, abrir: 3, relaxada: 4 }; // tudo conta como pinça
    processarDeteccao(s, deteccao(0, [{ lado: "Right", pontos: ABERTA() }]), REGRA);
    expect(s.maos[0].gesto).toBe("PINCA");
  });

  it("mão que some é removida e libera filtros", () => {
    const s = novaSessao(MAPEAMENTO_PC);
    processarDeteccao(s, deteccao(0, [{ lado: "Right", pontos: ABERTA() }]), REGRA);
    processarDeteccao(s, deteccao(50, []), REGRA);
    expect(s.maos).toHaveLength(0);
    expect(s.filtros.size).toBe(0);
  });
});

describe("fpsRecente", () => {
  it("calcula a partir dos instantes", () => {
    expect(fpsRecente([0, 50, 100, 150])).toBeCloseTo(20);
    expect(fpsRecente([0])).toBe(0);
  });
});
