import { ActionFormData, ModalFormData } from '@minecraft/server-ui';
import { getSettings, resetSettings, saveSettings } from './config.js';

const SPEEDS = [1.4, 1.8, 2.2, 2.8, 3.4];
const SPEED_LABELS = ['100 km/h', '130 km/h', '158 km/h', '200 km/h', '245 km/h'];
const EVENT_MIN = [6, 12, 20, 30];
const EVENT_LABELS = ['a cada ~6 min', 'a cada ~12 min', 'a cada ~20 min', 'a cada ~30 min'];

// Campos do menu, na ordem em que aparecem (chave, tipo, rotulo)
const FIELDS = [
  ['destruction', 'toggle', '§cDestruição do cenário'],
  ['intensity', 'slider', 'Intensidade da destruição (1 = leve, 3 = devastador)'],
  ['drops', 'toggle', 'Blocos destruídos soltam itens'],
  ['fire', 'toggle', 'Visão de calor incendeia e derrete'],
  ['fastSpeed', 'speed', 'Velocidade do voo supersônico'],
  ['invulnerable', 'toggle', 'Invulnerável enquanto transformado (inimigos fortes gastam vigor)'],
  ['autoDash', 'toggle', 'Investida automática até o inimigo na mira'],
  ['events', 'toggle', '§6Eventos aleatórios (meteoros e Eclipse)'],
  ['eventMinutes', 'events', 'Frequência dos eventos'],
  ['protectFriends', 'toggle', 'Poupar aldeões, golens e animais domesticados'],
  ['hurtPlayers', 'toggle', 'Poderes em área atingem outros jogadores'],
  ['shake', 'toggle', 'Tremor de câmera'],
  ['particles', 'slider', 'Partículas (1 = econômico, 3 = máximo)'],
  ['protectContainers', 'toggle', 'Proteger baús e blocos com itens'],
  ['punchBreak', 'toggle', 'Soco quebra blocos na hora (super força)'],
  ['invertStrafe', 'toggle', 'Inverter esquerda/direita no voo'],
  ['hud', 'toggle', 'Mostrar velocidade, combos e poderes na tela'],
];

/** Menu principal (agachar + usar o Emblema). actions: { eclipse(), meteors(), on } */
export function openMenu(player, actions) {
  const form = new ActionFormData().title('§6§lSOLARIS').body(actions.on ? '§7O que você quer fazer?' : '§7Transforme-se com o Emblema para os desafios.');
  const items = [];
  if (actions.on) {
    form.button('§4§lDesafiar o Eclipse\n§r§8o rival com os seus poderes'); items.push(actions.eclipse);
    form.button('§6§lChuva de meteoros\n§r§8intercepte antes do impacto'); items.push(actions.meteors);
  }
  form.button('§fConfigurações'); items.push(() => openSettings(player));
  form.button('§7Controles'); items.push(() => showControls(player));
  form.show(player).then((res) => {
    if (res.canceled || res.selection === undefined) return;
    try { items[res.selection]?.(); } catch (e) { /* */ }
  }).catch(() => { /* fechado */ });
}

export function showControls(player) {
  const body = [
    '§6Transformar:§f usar o Emblema Solar',
    '§6Voar:§f pulo duplo  §8|  §6Supersônico:§f correr voando (Mach 2 depois de 2,5 s)',
    '§6Decolar com cratera:§f segurar agachar parado e pular',
    '§6Giro de esquiva:§f tocar duas vezes para o lado voando',
    '§6Looping:§f tocar duas vezes no pulo voando',
    '§6Super velocidade:§f correr no chão',
    '',
    '§6Combate:§f 6 golpes no chão e 3 no ar; o uppercut joga o inimigo para cima',
    '§6Investida:§f atacar no vazio com um inimigo na mira voa até ele',
    '§6Agarrar:§f agachado, bata num inimigo; solte o agachar para arremessar',
    '§6Arrancar rocha:§f agachado, bata no chão; solte o agachar para arremessar',
    '§6Defender:§f agachar durante a luta com o Eclipse',
    '',
    '§6Itens de poder:§f voo, visão de calor, sopro congelante, super soco, impacto',
    '§6Explosão Solar:§f voando, agache e use o Impacto',
    '§6Choque de raios:§f use a visão de calor contra a do Eclipse e não solte',
  ].join('\n');
  new ActionFormData().title('§6Controles').body(body).button('OK').show(player).catch(() => { /* */ });
}

/** Configuracoes. */
export function openSettings(player) {
  const s = getSettings();
  const form = new ModalFormData().title('§6§lSolaris §r§8- Configurações');
  for (const [key, type, label] of FIELDS) {
    if (type === 'toggle') form.toggle(label, { defaultValue: !!s[key] });
    else if (type === 'slider') form.slider(label, 1, 3, { defaultValue: s[key], valueStep: 1 });
    else if (type === 'events') form.dropdown(label, EVENT_LABELS, { defaultValueIndex: Math.max(0, EVENT_MIN.findIndex((v) => v >= s.eventMinutes)) });
    else form.dropdown(label, SPEED_LABELS, { defaultValueIndex: Math.max(0, SPEEDS.findIndex((v) => v >= s.fastSpeed - 0.01)) });
  }
  form.toggle('§eRestaurar o padrão', { defaultValue: false });
  form.submitButton('Salvar');
  form.show(player).then((res) => {
    if (res.canceled || !res.formValues) return;
    const v = res.formValues;
    if (v[FIELDS.length]) {
      resetSettings();
      player.sendMessage('§6[Solaris]§r Configurações restauradas para o padrão.');
      return;
    }
    const out = {};
    FIELDS.forEach(([key, type], i) => {
      if (type === 'toggle') out[key] = !!v[i];
      else if (type === 'slider') out[key] = Number(v[i]);
      else if (type === 'events') out[key] = EVENT_MIN[Number(v[i])] ?? 12;
      else out[key] = SPEEDS[Number(v[i])] ?? 2.2;
    });
    saveSettings(out);
    player.sendMessage('§6[Solaris]§r Configurações salvas.');
  }).catch(() => { /* formulario fechado */ });
}
