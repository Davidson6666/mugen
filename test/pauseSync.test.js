import test from 'node:test';
import assert from 'node:assert/strict';
import { LockstepClient } from '../src/systems/net/LockstepClient.js';

// Pausa online: quem pausa avisa o adversario pelos dois caminhos (servidor e
// conexao direta), e o aviso dele chega a Battle por onPause.
function client() {
  const sent = [];
  const peerSent = [];
  const handlers = new Map();
  const instance = new LockstepClient({ matchId: 'm', initiator: true, RTC: undefined });
  instance.channel = {
    send: (message) => sent.push(message),
    on: (_type, filter, callback) => handlers.set(filter.event, callback),
  };
  instance.peer = { open: true, send: (text) => { peerSent.push(JSON.parse(text)); return true; }, close() {} };
  return { instance, sent, peerSent, handlers };
}

test('pausa online: o aviso sai pelo servidor e pela conexao direta', () => {
  const { instance, sent, peerSent } = client();
  instance.sendControl('pause', { on: true });
  assert.equal(sent.at(-1).event, 'delay:pause');
  assert.deepEqual(sent.at(-1).payload, { on: true });
  assert.deepEqual(peerSent.at(-1), { c: 'pause', p: { on: true } });
});

test('pausa online: o aviso do adversario chega ao onPause, pelo servidor ou pela conexao direta', () => {
  const { instance, handlers } = client();
  instance.bind();
  assert.ok(handlers.has('delay:pause'), 'o canal escuta o aviso de pausa');
  const received = [];
  instance.onPause = (payload) => received.push(payload);
  handlers.get('delay:pause')({ payload: { on: true } }); // pelo servidor
  instance.control('pause', { on: false }); // pela conexao direta
  assert.deepEqual(received, [{ on: true }, { on: false }]);
});

test('pausa online: o aviso conta como sinal de vida do adversario', () => {
  const { instance } = client();
  instance.lastRemoteAt = 0;
  instance.control('pause', { on: true });
  assert.ok(instance.lastRemoteAt > 0, 'pausado nao pode virar W.O.');
});

test('pausa online: o aviso nao vira medicao de atraso', () => {
  const { instance } = client();
  instance.onPause = () => {};
  const before = instance.rtt;
  instance.control('pause', { on: true });
  assert.equal(instance.rtt, before);
});
