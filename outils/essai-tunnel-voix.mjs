// node --test outils/essai-tunnel-voix.mjs — ni accès réseau, ni ouverture de relais.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import https from 'node:https';
import {attendreAdresse, creerSondeRelais, raisonDuRelais} from '../lib/tunnel-voix.mjs';

const origine = 'https://relais.invalid';
const voix = '{"service":"derush-voix","version":1}';
const erreur = code => Object.assign(new Error('détail confidentiel'), {code});
const signal = new AbortController().signal;
const dns = (...adresses) => ({resolve4: async () => adresses});

// Les deux sorties réseau sont interceptées. Chaque appel consomme au plus une réponse de la liste.
function simuler(t, reponses, noms = []) {
  const essais = [], demandes = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    demandes.push({url, options});
    const {statut = 200, adresses = [], code = 0} = noms.shift() ?? {statut: 500};
    return Response.json({Status: code, Answer: adresses.map(data => ({type: 1, data})), Authority: [{type: 6, TTL: 60}]}, {status: statut});
  });
  t.mock.method(https, 'get', (url, options, recevoir) => {
    let adresse = 'système';
    options.lookup?.(new URL(url).hostname, {}, (_, ip) => { adresse = ip; });
    essais.push({adresse, url, options});
    const req = new EventEmitter();
    const {code, statut = 200, texte = voix} = reponses.shift() ?? {code: 'ENETUNREACH'};
    queueMicrotask(() => {
      if (code) req.emit('error', erreur(code));
      else recevoir(Object.assign(Readable.from([texte]), {statusCode: statut}));
    });
    return req;
  });
  return {essais, demandes};
}

test('la deuxième adresse répond quand la première reste inaccessible', async t => {
  const {essais, demandes} = simuler(t, [{code: 'ECONNREFUSED'}, {}]);
  const sonder = creerSondeRelais(origine, dns('192.0.2.1', '192.0.2.1', '192.0.2.2'), 'derush-voix');
  assert.match(await sonder(signal), /connexion HTTPS/);
  assert.equal(essais.length, 1);
  assert.equal(await sonder(signal), null);
  assert.deepEqual(essais.map(e => e.adresse), ['192.0.2.1', '192.0.2.2']);
  for (const {url, options} of essais) {
    assert.equal(url, origine + '/sante');
    assert.equal(options.rejectUnauthorized, true);
    assert.equal(options.agent, false);
    assert.equal(options.headers.Authorization, undefined);
  }
  assert.equal(demandes.length, 0);
});

test('après la dernière IPv4, le système peut choisir son chemin', async t => {
  const {essais} = simuler(t, [{code: 'ETIMEDOUT'}, {}]);
  const sonder = creerSondeRelais(origine, dns('192.0.2.1'), 'derush-voix');
  assert.match(await sonder(signal), /HTTPS/);
  assert.equal(await sonder(signal), null);
  assert.equal(essais[1].options.lookup, undefined);
  assert.equal(essais[1].options.family, undefined);
});

test('nom encore inconnu puis disponible par DNS sur HTTPS sans redirection', async t => {
  const {essais, demandes} = simuler(t, [{}], [{adresses: ['sans adresse', '192.0.2.3']}]);
  const sonder = creerSondeRelais(origine, {resolve4: async () => { throw erreur('ENOTFOUND'); }}, 'derush-voix');
  assert.match(await sonder(signal), /DNS/);
  assert.equal(essais.length + demandes.length, 0);
  assert.equal(await sonder(signal), null);
  assert.equal(demandes.length, 1);
  assert.equal(demandes[0].options.redirect, 'error');
  assert.equal(essais[0].adresse, '192.0.2.3');
});

test('une panne passagère du relais peut disparaître sans changer de lien', async t => {
  const {essais} = simuler(t, [{statut: 502}, {}]);
  const sonder = creerSondeRelais(origine, dns('192.0.2.1'), 'derush-voix');
  assert.match(await sonder(signal), /502/);
  assert.equal(await sonder(signal), null);
  assert.equal(essais[0].url, essais[1].url);
});

test('nom absent malgré HTTP 200, puis publié sans interroger le cache du PC', async t => {
  const {essais, demandes} = simuler(t, [{}], [{code: 3}]);
  let publie = false;
  const autorite = {resolve4: async () => {
    if (!publie) throw erreur('ENOTFOUND');
    return ['192.0.2.1'];
  }};
  const sonder = creerSondeRelais(origine, autorite, 'derush-voix');
  for (let i = 0; i < 5; i++) assert.match(await sonder(signal), /DNS/);
  assert.equal(essais.length, 0);
  assert.equal(demandes.length, 1);
  publie = true;
  assert.equal(await sonder(signal), null);
  assert.deepEqual(essais.map(e => e.adresse), ['192.0.2.1']);
});

test('si le DNS sur HTTPS est indisponible, le système peut encore répondre', async t => {
  const {essais} = simuler(t, [{}], [{statut: 503}]);
  assert.equal(await creerSondeRelais(origine, null, 'derush-voix')(signal), null);
  assert.equal(essais[0].adresse, 'système');
});

for (const [cas, reponse, motif] of [
  ['limitation', {statut: 429}, /429/],
  ['accès refusé', {statut: 403}, /403/],
  ['redirection', {statut: 302}, /302/],
  ['mauvais certificat', {code: 'ERR_TLS_CERT_ALTNAME_INVALID'}, /certificat/],
  ['autre service', {texte: '{"service":"derush-mobile"}'}, /service/],
  ['réponse illisible', {texte: '<html></html>'}, /service/],
  ['réponse trop longue', {texte: voix + ' '.repeat(512)}, /service/],
]) {
  test(cas + ' : aucun autre essai ni détail privé', async t => {
    const {essais} = simuler(t, [reponse, {}]);
    const sonder = creerSondeRelais(origine, dns('192.0.2.1', '192.0.2.2'), 'derush-voix');
    await assert.rejects(sonder(signal), e => e.relais && motif.test(e.message) && !/confidentiel|relais\.invalid/.test(e.message));
    assert.equal(essais.length, 1);
  });
}

test('les limitations de création et de vérification se distinguent', async t => {
  const {essais} = simuler(t, [], [{statut: 429}]);
  assert.match(raisonDuRelais('429 Too Many Requests'), /ouvrir un nouveau lien/);
  await assert.rejects(creerSondeRelais(origine, null, 'derush-voix')(signal), /vérifications.*429/);
  assert.equal(essais.length, 0);
});

test('un refus ou un certificat invalide du DNS sur HTTPS interrompt la vérification', async t => {
  const {essais} = simuler(t, [], [{statut: 403}]);
  await assert.rejects(creerSondeRelais(origine, null, 'derush-voix')(signal), /DNS.*403/);
  globalThis.fetch.mock.mockImplementation(async () => { throw new Error('détail confidentiel', {cause: erreur('CERT_HAS_EXPIRED')}); });
  await assert.rejects(creerSondeRelais(origine, null, 'derush-voix')(signal), /certificat/);
  assert.equal(essais.length, 0);
});

test('une annulation pendant la résolution empêche le départ de la requête', async t => {
  const {essais} = simuler(t, [{}]);
  const arret = new AbortController();
  const autorite = {resolve4: async () => { arret.abort(); return ['192.0.2.1']; }};
  await assert.rejects(creerSondeRelais(origine, autorite, 'derush-voix')(arret.signal), {name: 'AbortError'});
  assert.equal(essais.length, 0);
});

for (const service of ['derush-mobile', 'derush-projection']) {
  test('porte dédiée de ' + service, async t => {
    simuler(t, [{texte: JSON.stringify({service})}]);
    assert.equal(await creerSondeRelais(origine, dns('192.0.2.1'), service)(signal), null);
  });
}

// Le temps simulé n'avance que pendant les pauses de la vraie boucle. Ni résolution ni connexion distante.
function publicationTardive(t, a, reponses = [{}], service = 'derush-voix') {
  let ms = 0;
  const etapes = [], pauses = [], arret = new AbortController();
  t.mock.method(Date, 'now', () => ms);
  const {essais, demandes} = simuler(t, reponses, Array.from({length: 40}, () => ({code: 3})));
  const autorite = {resolve4: async () => {
    if (ms < a) throw erreur('ENOTFOUND');
    return ['192.0.2.3'];
  }};
  const verifier = creerSondeRelais(origine, autorite, service);
  const suivre = (saluer = () => {}) => attendreAdresse(verifier, service, arret.signal, e => {
    etapes.push(e);
    saluer(arret);
  }, async (duree, _, options) => {
    options.signal.throwIfAborted();
    pauses.push(duree);
    ms += duree;
  });
  return {suivre, essais, demandes, etapes, pauses, duree: () => ms};
}

test('publication après les deux minutes et le délai de la commande, un seul relais puis HTTPS', async t => {
  const p = publicationTardive(t, 480000);
  await p.suivre();
  assert.deepEqual(p.etapes, ['publication']);
  assert.ok(p.duree() >= 480000 && p.duree() <= 510000);
  assert.ok(p.pauses.slice(-10).every(ms => ms === 30000));
  assert.ok(p.demandes.length <= 9);
  assert.deepEqual(p.essais.map(e => e.url), [origine + '/sante']);
  assert.equal(p.essais[0].options.rejectUnauthorized, true);
});

test('publication rapide, aucune mise en attente', async t => {
  const p = publicationTardive(t, 3000);
  await p.suivre();
  assert.deepEqual(p.etapes, []);
  assert.equal(p.essais.length, 1);
});

test('un nom absent ne laisse pas un studio en attente sans limite', async t => {
  const p = publicationTardive(t, Infinity);
  await assert.rejects(p.suivre(), /DNS/);
  assert.equal(p.duree(), 35 * 60000);
  assert.equal(p.essais.length, 0);
  assert.deepEqual(p.etapes, ['publication']);
});

for (const service of ['derush-mobile', 'derush-projection']) {
  test('délai inchangé pour ' + service, async t => {
    const p = publicationTardive(t, Infinity, [], service);
    await assert.rejects(p.suivre(), /DNS/);
    assert.equal(p.duree(), 110000);
    assert.deepEqual(p.etapes, []);
  });
}

test('une annulation pendant la publication coupe immédiatement les contrôles', async t => {
  const p = publicationTardive(t, 420000);
  await assert.rejects(p.suivre(abandon => abandon.abort()), {name: 'AbortError'});
  assert.equal(p.essais.length, 0);
  assert.ok(p.duree() < 45000);
});

test('après publication, une limitation reste définitive', async t => {
  const p = publicationTardive(t, 420000, [{statut: 429}, {}]);
  await assert.rejects(p.suivre(), /429/);
  assert.equal(p.essais.length, 1);
});

test('même après une longue attente, un mauvais certificat arrête tout', async t => {
  const p = publicationTardive(t, 600000, [{code: 'ERR_TLS_CERT_ALTNAME_INVALID'}, {}]);
  await assert.rejects(p.suivre(), /certificat/);
  assert.equal(p.essais.length, 1);
});

test('une panne du résolveur local sans confirmation de nom absent garde le délai court', async t => {
  let ms = 0;
  t.mock.method(Date, 'now', () => ms);
  simuler(t, Array.from({length: 20}, () => ({code: 'EAI_AGAIN'})));
  const verifier = creerSondeRelais(origine, null, 'derush-voix');
  await assert.rejects(attendreAdresse(verifier, 'derush-voix', signal, () => assert.fail('publication'), async d => { ms += d; }), /DNS de cet ordinateur/);
  assert.equal(ms, 110000);
});

test('si un refus arrive après la réponse DNS, aucune adresse de secours', async t => {
  const p = publicationTardive(t, 1200000, [{statut: 403}, {}]);
  await assert.rejects(p.suivre(), /403/);
  assert.equal(p.essais.length, 1);
});

test('si une autre porte répond après la publication, aucun lien', async t => {
  const p = publicationTardive(t, 540000, [{texte: '{"service":"derush-mobile"}'}, {}]);
  await assert.rejects(p.suivre(), /service/);
  assert.equal(p.essais.length, 1);
});

test('la lenteur du DNS ne prolonge pas une panne HTTPS après publication', async t => {
  const p = publicationTardive(t, 450000, Array.from({length: 20}, () => ({statut: 502})));
  await assert.rejects(p.suivre(), /502/);
  assert.ok(p.duree() >= 560000 && p.duree() < 590000);
});
