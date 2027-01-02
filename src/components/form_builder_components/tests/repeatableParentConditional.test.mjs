import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFormRules, collectActiveAnswers, validatePage } from '../utils/ruleEngine.js';
const makeForm = (action = 'hide') => ({ pages: [{ id: 'page-1', fields: [
  { id: 'trigger-id', key: 'include_dependants', type: 'checkbox', label: 'Include dependants' },
  { id: 'group-id', key: 'dependants', type: 'repeatable', label: 'Dependants', required: true, minItems: 1, maxItems: 4,
    children: [{ id: 'child-id', key: 'full_name', type: 'text', label: 'Full name', required: true }] },
] }], rules: [{ id: 'rule-1', enabled: true, logic: 'AND', conditions: [
  { fieldKey: 'include_dependants', operator: 'equals', value: 'true' },
], action, targetType: 'field', targetId: 'group-id' }] });
test('parent repeatable group is hidden when its condition does not match', () => {
  const form = makeForm('show'); const state = evaluateFormRules(form, { include_dependants: false });
  assert.equal(state.fields['group-id'].visible, false);
  assert.deepEqual(collectActiveAnswers(form, { include_dependants: false, dependants: [] }, state), { include_dependants: false });
});
test('parent repeatable group becomes visible and remains one parent answer when condition matches', () => {
  const form = makeForm('show'); const answers = { include_dependants: true, dependants: [{ full_name: 'Ama' }] };
  const state = evaluateFormRules(form, answers); assert.equal(state.fields['group-id'].visible, true);
  assert.deepEqual(collectActiveAnswers(form, answers, state).dependants, [{ full_name: 'Ama' }]);
});
test('disabling parent repeatable group excludes it from active answers and validation', () => {
  const form = makeForm('disable'); const answers = { include_dependants: true, dependants: [] };
  const state = evaluateFormRules(form, answers); assert.equal(state.fields['group-id'].enabled, false);
  assert.deepEqual(validatePage(form.pages[0], answers, state), {});
  assert.equal(Object.hasOwn(collectActiveAnswers(form, answers, state), 'dependants'), false);
});
test('parent repeatable group validation still applies when visible and enabled', () => {
  const form = makeForm('show'); const answers = { include_dependants: true, dependants: [] };
  const state = evaluateFormRules(form, answers); assert.ok(validatePage(form.pages[0], answers, state).dependants);
});
