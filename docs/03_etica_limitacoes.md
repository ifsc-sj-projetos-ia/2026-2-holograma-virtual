# 3. Análise Ética e Limitações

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

- **Cardboard tapa a visão periférica:** usar sentado ou em área livre, nunca andando. O app mostra esse aviso na tela de entrada do modo Cardboard, junto com o lembrete de pausas.
- **Enjoo de movimento (cybersickness)** é comum em VR de celular, sobretudo com latência alta. Recomendar sessões curtas, e manter a opção de usar sem a tela dividida.
- **Fadiga do braço ("gorilla arm"):** manter a mão erguida cansa. A demo deve ser curta.
- Crianças pequenas não devem usar óculos de VR por muito tempo. Seguir as recomendações do fabricante do Cardboard.

## Limitações técnicas

- **Profundidade aproximada:** com uma única câmera, a distância da mão é estimada pelo tamanho aparente dela.
- **Sem mapeamento do ambiente:** os objetos ficam fixos em relação à direção do olhar (3 graus de liberdade), não presos a uma mesa real.
- **Câmera mono:** os dois olhos veem o mesmo vídeo de fundo. Só os objetos 3D têm efeito estéreo.
- **Só Android**, e de preferência com Cardboard que **não tampe a câmera traseira**.
- **Uma mão por vez** e 5 gestos.

## Usos não recomendados

- Qualquer aplicação em que um erro de gesto cause dano real: controlar máquinas, veículos ou equipamentos médicos.
- Uso prolongado, ou por crianças sem supervisão.
