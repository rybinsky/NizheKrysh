import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atStation, initCampaign } from '../src/campaign.js';
import { initCamp } from '../src/camp.js';
import { fresh } from '../src/expedition.js';
import { onRoad } from '../src/geography.js';
import { regionalResidents, regionalTalk } from '../src/regionalResidents.js';

function meeting(local) {
  const a = { ...local, hp: 100, helped: false };
  const p = { ...fresh(), x: a.x, z: a.z };
  initCamp(p);
  initCampaign(p);
  const ui = {
    panel(type, tag, name, html, buttons) {
      assert.equal(type, 'talk');
      assert.equal(name, a.name);
      ui.text = html;
      ui.accept = buttons[1]?.[1];
    },
    saved: 0,
    save: () => ui.saved++,
    resume: () => {},
    tell: () => {},
  };
  return { a, p, ui, talk: () => regionalTalk(a, p, ui) };
}

test('Civilian walks remain reachable outside station interaction zones and traffic', () => {
  assert.deepEqual(regionalResidents.map((a) => a.region), ['mill', 'garden', 'clinic', 'observatory']);
  for (const local of regionalResidents) {
    const { a, p } = meeting(local);
    for (let i = 0; i <= 20; i++) {
      p.x = a.x + ((a.toX - a.x) * i) / 20;
      p.z = a.z + ((a.toZ - a.z) * i) / 20;
      assert.equal(atStation(p), undefined);
      assert.ok(!onRoad(p.x, p.z));
    }
  }
});

test('Personal requests can pay only once, preserve the main quest and reflect the local decision', () => {
  for (const local of regionalResidents) {
    const { a, p, ui, talk } = meeting(local);
    talk();
    assert.equal(ui.accept, undefined);
    Object.assign(p.stock, { metal: 4, wood: 4, cloth: 4 });
    talk();
    const accept = ui.accept;
    accept();
    assert.ok(a.helped);
    const result = structuredClone(p);
    accept();
    assert.deepEqual(p, result);
    assert.equal(ui.saved, 1);
    assert.deepEqual(p.campaign.done, {});
    talk();
    assert.equal(ui.accept, undefined);
    const before = ui.text;
    p.campaign.done[a.region] = 'people';
    talk();
    const aid = ui.text;
    p.campaign.done[a.region] = 'works';
    talk();
    assert.equal(new Set([before, aid, ui.text]).size, 3);
    if (a.region === 'clinic') assert.equal(p.med, 3);
  }
});
