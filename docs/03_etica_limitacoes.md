# 3. Análise Ética e Limitações

## Motivação e benefício pretendido

O projeto existe para que **ver e manipular objetos 3D com as mãos** deixe de depender de óculos caros. Dois públicos guiam as escolhas:

- **Educação (aprendizagem):** manipular o que se estuda — segurar um planeta, girar uma fruta, comparar animais — tende a engajar mais que olhar uma imagem. Ao mirar um objeto, o app mostra e lê em voz alta uma curiosidade curta. O custo é o de um celular comum e um Cardboard de papelão, ou a webcam da escola, sem instalar nada.
- **Engenharia:** conjuntos mecânicos escondem o que importa. Na Oficina, as duas mãos **abrem o conjunto em vista explodida** e apontar cada peça mostra a sua função; dá para entender como as peças se encaixam (por exemplo, por que a coroa gira mais devagar e com mais força) sem desmontar uma peça real nem ter um software de CAD.

O benefício é um **primeiro contato concreto e barato**, não um substituto da aula, do professor, do laboratório ou da documentação técnica. As seções abaixo tratam dos riscos que esse uso traz.

### Cuidados específicos desses públicos

- **Conteúdo correto:** as curiosidades foram escritas para crianças e conferidas; o que é simplificação é dito na tela (no Sistema Solar, "os tamanhos não estão em escala"). Um erro de conteúdo num app educativo vira um erro aprendido, então o texto fica em dados versionados (`web/lib/catalogo.ts`), fáceis de revisar.
- **Crianças:** uso curto e com supervisão; sem coleta de dados de menores sem o consentimento dos responsáveis (a página de coleta pede ID anônimo e consentimento, mas não verifica idade — por isso a coleta deve ser feita por um adulto responsável).
- **Acessibilidade:** quem tem mobilidade reduzida nas mãos ou nos dedos pode não conseguir fazer a pinça ou abrir o conjunto. A calibragem da pinça reduz o problema, mas não o elimina; a mira por tempo (sem gesto) ajuda, e alternativas como botões continuam necessárias em contexto de sala de aula.
- **Engenharia:** o redutor é um **modelo didático simplificado**, sem medidas, tolerâncias ou materiais reais. Não deve ser usado como referência para fabricação, montagem ou manutenção.

## Vieses dos dados

- **Mudança de domínio:** a HaGRIDv2 tem fotos de câmera frontal, a distância, com a palma voltada para a câmera. O app usa câmera traseira, em primeira pessoa e de perto. Um modelo treinado só com a HaGRID pode funcionar mal no uso real. Medido no E2: o F1 cai de 0,988 para 0,76 na webcam do PC, e a pinça é a mais afetada.
- **Diversidade de mãos:** os landmarks dependem do MediaPipe, cujo desempenho pode variar com o **tom de pele**, a **iluminação**, o tamanho da mão, anéis e tatuagens, e com **mãos com deficiência, amputação ou mobilidade reduzida**. Os metadados da HaGRID permitem medir o desempenho por grupo de etnia e idade estimados. Esses rótulos são automáticos e imprecisos, e serão tratados com cautela.
- **Medido no E1:** a acurácia do MLP é parecida entre os grupos de etnia estimados (0,989–0,994), mas a base é desbalanceada: **86% das mãos do teste são de pessoas rotuladas como brancas**, e os grupos menores têm de 169 a 445 mãos. Os rótulos são estimativas automáticas da HaGRID, não autodeclarados.
- **Coleta própria pequena:** por enquanto, uma pessoa só (o autor), então os ganhos medidos são de personalização. Depois, poucas pessoas, provavelmente colegas de turma com perfil parecido. O resultado pode não valer para crianças, idosos ou outras populações.

## Privacidade

- O processamento é **100% no próprio aparelho** (celular ou computador): o MediaPipe e o classificador rodam no navegador. Nenhuma imagem ou vídeo é enviado a servidores ou salvo.
- A coleta (página `/coleta`) grava **só coordenadas numéricas** da mão. O app **exige** um ID anônimo (letras e números, nunca o nome) e a marcação do consentimento antes de abrir a câmera. O CSV é gerado no navegador e baixado pelo próprio participante; nada é enviado a servidores.
- Os dados da HaGRID têm rostos nas imagens originais, mas o projeto usa **só os landmarks da mão** das anotações. Nenhuma imagem de pessoa é baixada ou redistribuída.

## Segurança e saúde

- **Cardboard tapa a visão periférica:** no modo Celular dá para caminhar até os objetos, então só fazer isso em área livre e devagar. O app mostra esse aviso na tela de entrada, junto com o lembrete de pausas.
- **Enjoo de movimento (cybersickness)** é comum em VR de celular, sobretudo com latência alta. Recomendar sessões curtas, e manter a opção de usar sem a tela dividida.
- **Fadiga do braço ("gorilla arm"):** manter a mão erguida cansa. A demo deve ser curta.
- Crianças pequenas não devem usar óculos de VR por muito tempo. Seguir as recomendações do fabricante do Cardboard.

## Limitações técnicas

- **Profundidade estimada:** com uma única câmera, a distância da mão vem da comparação entre o tamanho dela na imagem e a forma real estimada pelo MediaPipe; mãos muito menores que a de um adulto precisam da opção "mão de criança".
- **AR 6DoF só com ARCore:** no modo Celular os objetos ficam presos ao mundo real (WebXR + ARCore), mas isso exige um Android compatível e o Chrome; sem ARCore, o modo simples usa só o giroscópio (3 graus de liberdade). O ARCore roda a 30 fps e pode "pular" quando perde o rastreamento.
- **Câmera mono:** os dois olhos veem a mesma imagem de fundo. Só os objetos 3D têm efeito estéreo.
- **Duas mãos e 5 gestos**; a pinça é geométrica e calibrável, os demais gestos vêm do modelo treinado (avaliado com uma pessoa só na coleta própria).

## Usos não recomendados

- Qualquer aplicação em que um erro de gesto cause dano real: controlar máquinas, veículos ou equipamentos médicos.
- Uso prolongado, ou por crianças sem supervisão.
