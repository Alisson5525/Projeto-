// API falsa do @minecraft/server-ui: as respostas vem de uma fila preenchida pelo teste.
export const uiQueue = [];
class Form {
  title() { return this; } body() { return this; } button() { return this; } toggle() { return this; } slider() { return this; }
  dropdown() { return this; } submitButton() { return this; } textField() { return this; } label() { return this; } divider() { return this; }
  show() { const r = uiQueue.shift() ?? { canceled: true }; return Promise.resolve(r); }
}
export class ActionFormData extends Form {}
export class ModalFormData extends Form {}
export class MessageFormData extends Form { button1() { return this; } button2() { return this; } }
