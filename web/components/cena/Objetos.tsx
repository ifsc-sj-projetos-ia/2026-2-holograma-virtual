"use client";

import type { RefObject } from "react";

import type { Objeto } from "@/lib/interacao";
import type { SessaoMaos } from "@/lib/sessaoMaos";
import ObjetoVisual from "./ObjetoVisual";

/** Todos os objetos da cena. */
export default function Objetos({ objetos, sessaoRef }: { objetos: Objeto[]; sessaoRef: RefObject<SessaoMaos> }) {
  return (
    <>
      {objetos.map((o) => (
        <ObjetoVisual key={o.id} id={o.id} forma={o.forma} cor={o.cor} sessaoRef={sessaoRef} />
      ))}
    </>
  );
}
