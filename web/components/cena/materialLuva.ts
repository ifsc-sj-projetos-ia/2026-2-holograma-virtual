import * as THREE from "three";

/**
 * Material "de vidro" da luva, no estilo das mãos do Meta Quest: o centro é quase
 * transparente e as bordas brilham (efeito fresnel: quanto mais a superfície fica de lado
 * para quem olha, mais brilha). Assim a mão real continua visível por baixo (AR) e, no
 * escuro (PC/VR), a mão aparece como um contorno luminoso, sem parecer um boneco de palito.
 */
export function criarMaterialLuva(cor = "#9bdcff", opacidade = 1): THREE.ShaderMaterial {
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
        float borda = pow(1.0 - abs(dot(normalize(vNormal), normalize(vVista))), 2.2);
        vec3 c = mix(cor * 0.55, mix(cor, vec3(1.0), 0.45), borda);
        gl_FragColor = vec4(c, (0.12 + 0.88 * borda) * opacidade);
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
