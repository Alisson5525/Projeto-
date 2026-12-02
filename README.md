# Solaris 3.0 - Herói Voador (Minecraft Bedrock)

Addon de super-herói para Minecraft Bedrock: voo de verdade, combate com peso, poderes que mexem com o
mundo e um rival à altura. Sem XP, níveis ou desbloqueios: tudo está disponível desde o começo.

**Arquivo para instalar:** [`dist/Solaris.mcaddon`](dist/Solaris.mcaddon). Abra o arquivo no celular ou no PC
para importar e ative os dois pacotes (comportamento + recursos) no mundo. Requer Minecraft **1.26.30 ou mais novo**.
Os pacotes usam os mesmos identificadores da versão 2.3.1, então o jogo trata a instalação como atualização.

## O que há de novo na 3.0

**Animações**
- Todos os golpes foram refeitos quadro a quadro: preparação, golpe rápido, impacto, continuação e volta à guarda.
  O peso passa de uma perna para a outra e os pés ficam plantados no chão (cinemática inversa).
- **Hit-stop:** no impacto, a animação e o inimigo congelam por um instante antes de o inimigo voar, como em jogos de luta.
- A capa sacode a cada golpe e assenta sozinha.
- Animações novas: dano leve e pesado, arremessado girando no ar, nocaute, levantar com kip-up, defesa,
  arrancar rocha, investida voadora, provocação e segurar meteoro.
- Visão de calor com postura de força (inclina para dentro do raio conforme ele esquenta) e super soco com torção de corpo.
- **Primeira pessoa:** cada golpe e poder agora mexe o braço na tela.

**Combate**
- Combo de 6 golpes no chão e 3 no ar. O uppercut joga o inimigo para cima para continuar no ar, e o martelo aéreo
  crava o inimigo no chão.
- **Investida:** atacar no vazio com um inimigo na mira (até 14 blocos) faz o herói voar até ele e golpear.
  Isso ajuda muito no celular.
- Golpes no vazio também animam e soltam uma onda de ar.
- **Rochas:** agachado, bata no chão para arrancar um pedaço do terreno, com a textura real do bloco. Solte o agachar para arremessar.

**Desafios (sem progressão)**
- **Eclipse:** o rival, com os mesmos poderes e animações do herói. Ele ronda, investe com socos, usa visão de calor,
  agarra e arremessa e mergulha com onda de choque. Se você usar a visão de calor contra a dele, começa um
  **choque de raios**: segure até vencer. Há barra de chefe, fúria com pouca vida, derrota e fuga.
- **Vigor:** golpes do Eclipse e de meteoros gastam vigor em vez de vida. Com o vigor zerado você é arremessado e
  nocauteado, mas não morre: levanta com um kip-up.
- **Chuva de meteoros:** soque para estourar no ar, derreta com a visão de calor, congele com o sopro, ou agarre e devolva.
  Meteoros que chegam ao chão abrem crateras.
- **Eventos aleatórios:** de tempos em tempos (enquanto você está transformado) aparece uma chuva de meteoros ou o Eclipse.
  Há sempre um aviso antes, e dá para desligar ou mudar a frequência.

## Controles

| Ação | Como |
|---|---|
| Transformar | usar o **Emblema Solar** (crafting: ouro, redstone e diamante) |
| Menu (desafios, configurações, controles) | **agachar + usar o Emblema** |
| Voar | pulo duplo |
| Supersônico / Mach 2 | correr voando (Mach 2 depois de 2,5 s) |
| Giro de esquiva / looping | tocar duas vezes para o lado / no pulo, voando |
| Decolagem com cratera | segurar agachar parado e pular |
| Super velocidade | correr no chão |
| Combo | atacar (chão: 6 golpes, ar: 3) |
| Investida | atacar no vazio com um inimigo na mira |
| Agarrar e arremessar | agachado, bater no inimigo; soltar o agachar arremessa |
| Arrancar rocha | agachado, bater no chão; soltar o agachar arremessa |
| Agarrar meteoro | agachado, bater no meteoro; soltar o agachar devolve |
| Defender | agachar durante a luta com o Eclipse |
| Escapar do agarrão do Eclipse | bater várias vezes |
| Poderes | itens da barra: Voo, Visão de Calor, Sopro Congelante, Super Soco, Impacto |
| Explosão Solar | voando, agachar e usar o Impacto |

## Configurações

No menu (agachar + Emblema), em **Configurações**, você pode ajustar:

- destruição do cenário e a intensidade dela, e se os blocos destruídos soltam itens;
- fogo da visão de calor e velocidade do supersônico;
- invulnerabilidade, investida automática, eventos aleatórios e a frequência deles;
- proteção de aldeões, golens, pets e baús;
- tremor de câmera e quantidade de partículas (use 1 em celulares mais fracos).

## Para desenvolvedores

O código-fonte dos pacotes fica em `packs/`, e as ferramentas em `tools/` (Node 22):

- `npm run check` (em `tools/`): valida JSON e Molang com um parser estrito, confere referências entre os pacotes,
  checa os tipos dos scripts contra `@minecraft/server` 2.8.0 e roda o **teste de fumaça**. Esse teste executa
  os scripts num mundo simulado e percorre voo, combos, rocha, Eclipse e meteoros.
- `node anim/build.mjs`: gera as animações por quadros-chave a partir de poses (`tools/anim/defs`) e os controladores de animação.
- `node preview/run.mjs <cenário>`: renderiza animações em GIF e em folha de contato (`preview_out/`).
- `npm run build`: gera `dist/Solaris.mcaddon`.
