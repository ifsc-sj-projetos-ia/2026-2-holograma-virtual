import * as THREE from "three";

/**
 * Mão no estilo do Meta Quest (rastreamento de mãos): UMA silhueta cinza-azulada
 * translúcida, sem juntas aparentes, com a borda um pouco mais clara e que some suavemente
 * em direção ao pulso.
 *
 * A mão é feita de várias cápsulas que se sobrepõem. Para não aparecerem manchas nas
 * sobreposições, ela é desenhada em duas passadas:
 * 1. `criarPrepassLuva`: só grava a profundidade (sem cor) de todas as cápsulas;
 * 2. `criarMaterialLuva`: pinta apenas a superfície da frente (profundidade igual à gravada),
 *    em uma única camada translúcida.
 */
export const COR_LUVA = "#74879c";

export function criarPrepassLuva(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true });
}

export interface UniformsLuva {
  cor: { value: THREE.Color };
  borda: { value: THREE.Color };
  pulso: { value: THREE.Vector3 };
  comprimento: { value: number };
  opacidade: { value: number };
}

export function criarMaterialLuva(opacidade = 0.78): THREE.ShaderMaterial & { uniforms: UniformsLuva } {
  return new THREE.ShaderMaterial({
    uniforms: {
      cor: { value: new THREE.Color(COR_LUVA) },
      borda: { value: new THREE.Color("#ffffff") },
      pulso: { value: new THREE.Vector3() },
      comprimento: { value: 1 },
      opacidade: { value: opacidade },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vVista;
      varying vec3 vMundo;
      void main() {
        vec4 mundo = modelMatrix * vec4(position, 1.0);
        vMundo = mundo.xyz;
        vec4 p = viewMatrix * mundo;
        vNormal = normalize(normalMatrix * normal);
        vVista = normalize(-p.xyz);
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 cor;
      uniform vec3 borda;
      uniform vec3 pulso;
      uniform float comprimento;
      uniform float opacidade;
      varying vec3 vNormal;
      varying vec3 vVista;
      varying vec3 vMundo;
      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vVista))), 2.0);
        // some em direção ao pulso, como no Quest
        float sumir = smoothstep(0.05, 0.85, distance(vMundo, pulso) / comprimento);
        vec3 c = mix(cor, borda, fresnel * 0.55);
        gl_FragColor = vec4(c, (0.66 + 0.3 * fresnel) * sumir * opacidade);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
  }) as THREE.ShaderMaterial & { uniforms: UniformsLuva };
}
