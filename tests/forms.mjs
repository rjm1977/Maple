import assert from 'node:assert/strict';
import {Model} from 'survey-core';
const s=new Model({elements:[
  {type:'radiogroup',name:'power',choices:['electric','combustion'],isRequired:true},
  {type:'text',name:'charger',visibleIf:"{power} = 'electric'",isRequired:true},
  {type:'text',name:'fuel',visibleIf:"{power} = 'combustion'",isRequired:true}
]});
s.setValue('power','electric');
assert.equal(s.getQuestionByName('charger').isVisible,true);
assert.equal(s.getQuestionByName('fuel').isVisible,false);
assert.equal(s.validate(),false);
s.setValue('charger','Fixture A');
assert.equal(s.validate(),true);
s.setValue('power','combustion');
assert.equal(s.getQuestionByName('charger').isVisible,false);
assert.equal(s.getQuestionByName('fuel').isVisible,true);
assert.equal(s.validate(),false);
s.setValue('fuel','Fixture B');
assert.equal(s.validate(),true);
console.log('PASS: actual SurveyJS conditional and required validation');
