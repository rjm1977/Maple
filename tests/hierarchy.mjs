import assert from 'node:assert/strict';
import {hierarchy,tree} from 'd3-hierarchy';
const input={name:'Synthetic',children:[{name:'A',children:[{name:'1'},{name:'2'}]},{name:'B',children:[{name:'3'}]},{name:'C'}]};
const root=tree().size([2*Math.PI,100])(hierarchy(input));
assert.equal(root.descendants().length,7);assert.equal(root.links().length,6);
assert.ok(root.descendants().every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)));
assert.equal(root.y,0);assert.deepEqual(root.leaves().map(n=>n.data.name).sort(),['1','2','3','C']);
console.log('PASS actual D3 hierarchy and radial tree layout');
