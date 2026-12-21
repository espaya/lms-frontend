export const RULE_OPERATORS = ["equals","not_equals","contains","not_contains","is_empty","is_not_empty","greater_than","greater_or_equal","less_than","less_or_equal"];
export const RULE_ACTIONS = ["show","hide","enable","disable","show_page","hide_page","navigate_page"];

const empty = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
function compare(actual, operator, expected) {
  const a = actual, b = expected;
  switch (operator) {
    case "equals": return Array.isArray(a) ? a.includes(b) : String(a ?? "") === String(b ?? "");
    case "not_equals": return !compare(a, "equals", b);
    case "contains": return Array.isArray(a) ? a.includes(b) : String(a ?? "").toLowerCase().includes(String(b ?? "").toLowerCase());
    case "not_contains": return !compare(a, "contains", b);
    case "is_empty": return empty(a);
    case "is_not_empty": return !empty(a);
    case "greater_than": return a !== "" && b !== "" && Number(a) > Number(b);
    case "greater_or_equal": return a !== "" && b !== "" && Number(a) >= Number(b);
    case "less_than": return a !== "" && b !== "" && Number(a) < Number(b);
    case "less_or_equal": return a !== "" && b !== "" && Number(a) <= Number(b);
    default: return false;
  }
}
export function evaluateRule(rule, answers = {}) {
  if (rule.enabled === false || !rule.conditions?.length) return false;
  const outcomes = rule.conditions.map(c => compare(answers[c.fieldKey], c.operator, c.value));
  return rule.logic === "OR" ? outcomes.some(Boolean) : outcomes.every(Boolean);
}
export function evaluateFormRules(form, answers = {}) {
  const state = { fields: {}, pages: {}, navigation: null };
  (form.pages || []).forEach(p => { state.pages[p.id] = true; (p.fields || []).forEach(f => { state.fields[f.id] = { visible: true, enabled: true }; }); });
  const enabledRules = (form.rules || []).filter(r => r.enabled !== false);
  // A "show" rule means hidden by default until its condition matches.
  // A "hide" rule means visible by default and hidden only while it matches.
  enabledRules.forEach(rule => {
    const targetType = rule.targetType || (rule.action?.includes("page") ? "page" : "field");
    if (targetType === "page" || rule.action?.includes("page")) {
      if (rule.action === "show_page" && rule.targetId in state.pages) state.pages[rule.targetId] = false;
    } else if (state.fields[rule.targetId]) {
      if (rule.action === "show") state.fields[rule.targetId].visible = false;
      if (rule.action === "enable") state.fields[rule.targetId].enabled = false;
    }
  });
  enabledRules.forEach(rule => {
    if (!evaluateRule(rule, answers)) return;
    const targetType = rule.targetType || (rule.action?.includes("page") ? "page" : "field");
    const id = rule.targetId;
    if (targetType === "page" || rule.action?.includes("page")) {
      if (!(id in state.pages)) return;
      if (rule.action === "hide_page") state.pages[id] = false;
      if (rule.action === "show_page") state.pages[id] = true;
      if (rule.action === "navigate_page") state.navigation = id;
    } else if (state.fields[id]) {
      if (rule.action === "hide") state.fields[id].visible = false;
      if (rule.action === "show") state.fields[id].visible = true;
      if (rule.action === "disable") state.fields[id].enabled = false;
      if (rule.action === "enable") state.fields[id].enabled = true;
    }
  });
  return state;
}
export function validateFormSchema(form) {
  const errors = [];
  const allFields = (form.pages || []).flatMap(p => p.fields || []);
  const keys = new Map();
  allFields.forEach(f => {
    if (!f.key?.trim()) errors.push({ code:"missing_key", message:`"${f.label || f.type}" is missing a field key.`, fieldId:f.id });
    else if (keys.has(f.key)) errors.push({ code:"duplicate_key", message:`Duplicate field key "${f.key}".`, fieldId:f.id });
    else keys.set(f.key, f.id);
    if (["select","radio","checkboxes","multiselect"].includes(f.type) && !(f.options || []).length) errors.push({code:"missing_options",message:`${f.label} needs at least one option.`,fieldId:f.id});
    if (f.validation?.pattern) { try { new RegExp(f.validation.pattern); } catch { errors.push({code:"invalid_pattern",message:`${f.label}: validation pattern is not a valid regular expression.`,fieldId:f.id}); } }
  });
  const pageIds = new Set((form.pages || []).map(p => p.id));
  const fieldIds = new Set(allFields.map(f => f.id));
  (form.rules || []).forEach(r => {
    if (!RULE_ACTIONS.includes(r.action)) errors.push({code:"unsupported_action",message:`${r.name}: unsupported action "${r.action}".`});
    (r.conditions || []).forEach(c => {
      if (!keys.has(c.fieldKey)) errors.push({code:"missing_reference",message:`${r.name}: condition references missing field key "${c.fieldKey}".`});
      if (!RULE_OPERATORS.includes(c.operator)) errors.push({code:"unsupported_operator",message:`${r.name}: unsupported operator "${c.operator}".`});
    });
    const pageTarget = r.targetType === "page" || r.action?.includes("page");
    if (pageTarget && !pageIds.has(r.targetId)) errors.push({code:"missing_page_target",message:`${r.name}: target page no longer exists.`});
    if (!pageTarget && !fieldIds.has(r.targetId)) errors.push({code:"missing_field_target",message:`${r.name}: target field no longer exists.`});
    if (r.action === "navigate_page" && r.targetId) {
      const target = (form.pages || []).find(p => p.id === r.targetId);
      const sourceKeys = (r.conditions || []).map(c => c.fieldKey);
      if (target?.fields?.some(f => sourceKeys.includes(f.key))) errors.push({code:"navigation_cycle",message:`${r.name}: navigation target contains one of its own trigger fields; review for a navigation loop.`});
    }
  });
  return errors;
}
export function validateFieldValue(field, value) {
  const v = field.validation || {};
  const errors = [];
  const blank = empty(value);
  if (field.required && blank) errors.push(v.requiredMessage || `${field.label} is required.`);
  if (blank) return errors;
  const str = typeof value === "string" ? value : String(value);
  if (v.minLength != null && str.length < Number(v.minLength)) errors.push(v.minLengthMessage || `Enter at least ${v.minLength} characters.`);
  if (v.maxLength != null && str.length > Number(v.maxLength)) errors.push(v.maxLengthMessage || `Enter no more than ${v.maxLength} characters.`);
  if (v.min != null && Number(value) < Number(v.min)) errors.push(v.minMessage || `Value must be at least ${v.min}.`);
  if (v.max != null && Number(value) > Number(v.max)) errors.push(v.maxMessage || `Value must be no more than ${v.max}.`);
  if (v.pattern && !new RegExp(v.pattern).test(str)) errors.push(v.patternMessage || "The value format is invalid.");
  if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) errors.push("Enter a valid email address.");
  if (["select","radio"].includes(field.type) && field.options?.length && !field.options.includes(value)) errors.push("Select a valid option.");
  return errors;
}
export function validatePage(page, answers, ruleState) {
  const errors = {};
  (page.fields || []).forEach(field => {
    const status = ruleState?.fields?.[field.id] || {visible:true,enabled:true};
    if (!status.visible || !status.enabled) return;
    const messages = validateFieldValue(field, answers[field.key]);
    if (messages.length) errors[field.key] = messages;
  });
  return errors;
}
