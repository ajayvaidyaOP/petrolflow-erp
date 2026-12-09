import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vehicleCreditHistory } from '../src/lib/vehicle-history.ts';
const entry = (id, overrides = {}) => ({ id, type:'CREDIT_SALE', status:'POSTED', vehicleNumber:'mh27ab1234', occurredAt:'2026-10-01T20:00:00Z', amount:'0.10', quantityLitres:'0.001', ...overrides });
test('groups recorded credit slips with exact decimal amounts and no fabricated quantities', () => {
  const history = vehicleCreditHistory([entry('a'),entry('b',{amount:'0.20',quantityLitres:null}),entry('c',{type:'PAYMENT',amount:'999'}),entry('d',{status:'VOID'})]);
  assert.equal(history.rows.length,2);
  assert.deepEqual(history.groups,[{vehicle:'MH27AB1234',slips:2,amount:'0.30',litres:'0.001',missingQuantity:1}]);
});
test('filters dates in IST across UTC midnight, case-insensitive vehicle search', () => {
  const history = vehicleCreditHistory([entry('a'),entry('b',{occurredAt:'2026-10-01T18:29:59Z'})],'2026-10-02','2026-10-02','MH27');
  assert.deepEqual(history.rows.map(r=>r.id),['a']);
});
test('missing vehicle and empty result never invent records', () => {
  assert.equal(vehicleCreditHistory([entry('a',{vehicleNumber:null})]).groups[0].vehicle,'Unassigned vehicle');
  assert.deepEqual(vehicleCreditHistory([]),{rows:[],groups:[]});
  assert.equal(vehicleCreditHistory([entry('a')],'','','NOPE').rows.length,0);
});
