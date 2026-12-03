import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isReorderQuantityQuestion, formatVerifiedReorderReport } from '../dist/reorder-report.js';

test('routes aggregate reorder-quantity questions', () => {
  assert.equal(isReorderQuantityQuestion('How many units should we reorder?'), true);
  assert.equal(isReorderQuantityQuestion('What quantities should we purchase?'), true);
  assert.equal(isReorderQuantityQuestion('Show reorder recommendations'), true);
  assert.equal(isReorderQuantityQuestion('What is the reorder point of SKU FUSE-5A?'), false);
  assert.equal(isReorderQuantityQuestion('Which products are low on stock?'), false);
  assert.equal(isReorderQuantityQuestion('How many units are available?'), false);
});

test('formats a verified total of 104 units', () => {
  const data = { items: [
    {sku:'FUSE-5A',name:'5 A DIN rail fuse',available:'0',reorder_point:15,target_stock:30,suggested_quantity:'30'},
    {sku:'SENS-M12',name:'M12 inductive proximity sensor',available:'0',reorder_point:10,target_stock:20,suggested_quantity:'20'},
    {sku:'LBL-100X50',name:'100 x 50 mm thermal labels',available:'16',reorder_point:20,target_stock:40,suggested_quantity:'24'},
    {sku:'BOX-420',name:'420 mm shipping carton',available:'30',reorder_point:30,target_stock:60,suggested_quantity:'30'}
  ] };
  const text = formatVerifiedReorderReport(data);
  assert.match(text, /Total suggested: 104 units/);
  assert.match(text, /no purchase order was created/i);
  assert.match(text, /BOX-420.*30 units/);
});

test('rejects inconsistent tool data instead of inventing a quantity', () => {
  assert.throws(() => formatVerifiedReorderReport({items:[{
    sku:'FUSE-5A',name:'5 A DIN rail fuse',available:'0',reorder_point:15,
    target_stock:30,suggested_quantity:'45'
  }]}), /did not match/);
});
