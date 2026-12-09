import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessibleNavigation, activeSection, canOpen, landingPath, navigation } from '../src/lib/navigation.ts';

const permissions = [...new Set(navigation.flatMap(s => [s.permission, ...(s.anyOf ?? []), ...s.children.map(c => c.permission)]))];
for (const permission of permissions) {
  test(`single permission ${permission} has a permitted home and reachable links`, () => {
    const can = p => p === permission;
    const sections = accessibleNavigation(can);
    assert.ok(sections.length);
    assert.ok(landingPath(can));
    for (const section of sections) {
      const destination = [section, ...section.children].find(i => i.to === section.destination && canOpen(can, i));
      assert.ok(destination, `${section.destination} is not permitted`);
      assert.equal(activeSection(section.destination)?.to, section.to);
      assert.ok(section.children.every(c => canOpen(can, c)));
    }
  });
}
test('no rights means no destinations, including no dashboard redirect loop', () => {
  assert.deepEqual(accessibleNavigation(() => false), []);
  assert.equal(landingPath(() => false), undefined);
});
test('full access preserves original section ordering and destination', () => {
  assert.deepEqual(accessibleNavigation(() => true).map(s => s.destination), navigation.map(s => s.to));
});
test('child-only sections do not expose forbidden siblings or mutate source metadata', () => {
  const sections = accessibleNavigation(p => p === 'customers.read');
  assert.equal(sections.length, 1);
  assert.equal(sections[0].to, '/sales');
  assert.equal(sections[0].destination, '/customers');
  assert.deepEqual(sections[0].children.map(c => c.to), ['/customers', '/credit-billing', '/vehicle-history']);
  assert.equal(navigation.find(s => s.to === '/sales').children.length, 4);
});
