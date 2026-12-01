"use client";

import { Grid, Stars } from "@react-three/drei";
import { useMemo, type RefObject } from "react";
import * as THREE from "three";

/**
 * Fundo de realidade VIRTUAL dentro da sessão AR: uma cúpula opaca ao redor de quem usa
 * (esconde a câmera) com um chão de grade. O rastreamento continua 6DoF — dá para caminhar.
 * Quem posiciona a cúpula (sobre o usuário, no nível do chão) é o RenderizadorAR.
 */
export default function CeuVR({ visivel, estrelas, ceuRef }: {
  visivel: boolean;
  estrelas: boolean;
  ceuRef: RefObject<THREE.Group | null>;
}) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          topo: { value: new THREE.Color("#05070d") },
          horizonte: { value: new THREE.Color("#111b2e") },
          baixo: { value: new THREE.Color("#020305") },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 topo;
          uniform vec3 horizonte;
          uniform vec3 baixo;
          varying vec3 vDir;
          void main() {
            float h = vDir.y;
            vec3 c = h > 0.0 ? mix(horizonte, topo, pow(h, 0.6)) : mix(horizonte, baixo, pow(-h, 0.4));
            gl_FragColor = vec4(c, 1.0);
          }
        `,
      }),
    [],
  );
  return (
    <group ref={ceuRef} visible={visivel}>
      <mesh renderOrder={-100} material={material}>
        <sphereGeometry args={[40, 32, 16]} />
      </mesh>
      <Grid
        position={[0, 0.001, 0]}
        args={[30, 30]}
        cellSize={0.5}
        sectionSize={2}
        cellColor="#1e3a5f"
        sectionColor="#2b5f8f"
        cellThickness={0.6}
        sectionThickness={1}
        fadeDistance={14}
        infiniteGrid
      />
      {estrelas && <Stars radius={30} depth={8} count={1800} factor={2.5} fade speed={0.3} />}
    </group>
  );
}
