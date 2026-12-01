import * as THREE from "three";

/**
 * Material da luva no estilo das mãos do Meta Quest: preto e branco — corpo escuro e
 * translúcido com contorno branco (efeito fresnel: quanto mais a superfície fica de lado
 * para quem olha, mais clara e opaca). A mão real continua visível por baixo (AR) e, no
 * escuro (PC/VR), aparece como uma silhueta com borda branca.
 * `cor` tinge só o contorno (branco = mão livre; levemente colorido ao segurar/apontar).
 */
export function criarMaterialLuva(cor = "#ffffff", opacidade = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      cor: { value: new THREE.Color(cor) },
      opacidade: { value: opacidade },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vVista;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vVista = normalize(-p.xyz);
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 cor;
      uniform float opacidade;
      varying vec3 vNormal;
      varying vec3 vVista;
      void main() {
        float borda = pow(1.0 - abs(dot(normalize(vNormal), normalize(vVista))), 2.5);
        vec3 corpo = vec3(0.07);
        vec3 c = mix(corpo, cor, smoothstep(0.15, 0.9, borda));
        gl_FragColor = vec4(c, (0.42 + 0.58 * borda) * opacidade);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

/** Muda a cor da luva (o gesto atual tinge levemente a mão). */
export function pintarLuva(m: THREE.Material | THREE.Material[] | undefined, cor: string) {
  const mat = m as THREE.ShaderMaterial | undefined;
  mat?.uniforms?.cor?.value.set(cor);
}
