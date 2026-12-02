// Eventos aleatorios enquanto o heroi esta transformado: chuva de meteoros ou uma visita do Eclipse.
// Sem recompensa nem progressao: so coisas acontecendo no mundo. Desligavel nas configuracoes.
import { getSettings } from './config.js';
import { fightingEclipse, summonEclipse } from './eclipse.js';
import { actionbar, sound } from './fx.js';
import { showerActive, startMeteorShower } from './meteor.js';
import { V } from './vec.js';

const WARN = 160; // aviso 8 s antes

export function eventsTick(player, st, tick) {
  const s = getSettings();
  if (!s.events || !st.on || st.ko) return;
  try { if (player.dimension.id !== 'minecraft:overworld') return; } catch (e) { return; }
  if (fightingEclipse(player) || showerActive(player)) return;
  const every = Math.max(3, s.eventMinutes) * 1200;
  if (st.eventAt === undefined) st.eventAt = tick + every * (0.6 + Math.random() * 0.6);
  if (tick === Math.floor(st.eventAt) - WARN) {
    st.nextEvent = Math.random() < 0.55 ? 'meteors' : 'eclipse';
    actionbar(player, st.nextEvent === 'meteors' ? '§6Algo brilha no céu...' : '§4Uma sombra cobre o sol...');
    sound(player.dimension, 'ambient.weather.thunder', V.add(player.location, { x: 0, y: 40, z: 0 }), 0.8, 0.5);
  }
  if (tick >= st.eventAt) {
    st.eventAt = tick + every * (0.75 + Math.random() * 0.5);
    if ((st.nextEvent || 'meteors') === 'meteors') startMeteorShower(player, 10 + Math.floor(Math.random() * 6));
    else summonEclipse(player);
    st.nextEvent = undefined;
  }
}
