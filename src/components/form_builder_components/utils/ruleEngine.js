/**
 * FirstAccess LMS form schema rules and client-side preview validation.
 * Laravel remains the final authority for schema and submission validation.
 */
export const RULE_OPERATORS = [
  "equals", "not_equals", "contains", "not_contains", "is_empty", "is_not_empty",
  "greater_than", "greater_or_equal", "less_than", "less_or_equal",
];

export const RULE_ACTIONS = ["show", "hide", "enable", "disable", "show_page", "hide_page", "navigate_page"];

export const PRESENTATION_FIELD_TYPES = ["heading", "paragraph", "divider", "section", "pagebreak"];
const CHOICE_FIELD_TYPES = ["select", "radio", "checkboxes", "multiselect", "multi_select"];
const FILE_FIELD_TYPES = ["file", "image", "pdf"];
const DATE_FIELD_TYPES = ["date", "datetime", "datetime-local", "time"];
const NUMERIC_OPERATORS = ["greater_than", "greater_or_equal", "less_than", "less_or_equal"];
const empty = (value) => {
  if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.values(value).every((part) => empty(part));
  return false;
};

const asComparableDate = (value, type) => {
  if (typeof value !== "string" || !value.trim()) return NaN;
  // Date/time input values are ISO strings. Reject impossible calendar dates rather than
  // allowing Date.parse to normalize values such as February 31 into another month.
  if (type === "date") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const parsed = new Date(`${value}T00:00:00Z`);
    return parsed.toISOString().slice(0, 10) === value ? parsed.getTime() : NaN;
  }
  if (type === "datetime" || type === "datetime-local") {
    const match = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?$/.exec(value);
    if (!match) return NaN;
    const [, year, month, day, hour, minute, second = "0", fraction = "0"] = match;
    const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second), Number(fraction.padEnd(3, "0"))));
    if (parsed.getUTCFullYear() !== Number(year) || parsed.getUTCMonth() !== Number(month) - 1 || parsed.getUTCDate() !== Number(day)) return NaN;
    return parsed.getTime();
  }
  if (type === "time") {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
    return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
  }
  return NaN;
};

function compare(actual, operator, expected, sourceField) {
  switch (operator) {
    case "equals":
      return Array.isArray(actual) ? actual.some((item) => String(item) === String(expected)) : String(actual ?? "") === String(expected ?? "");
    case "not_equals": return !compare(actual, "equals", expected, sourceField);
    case "contains":
      return Array.isArray(actual)
        ? actual.some((item) => String(item).toLowerCase().includes(String(expected ?? "").toLowerCase()))
        : String(actual ?? "").toLowerCase().includes(String(expected ?? "").toLowerCase());
    case "not_contains": return !compare(actual, "contains", expected, sourceField);
    case "is_empty": return empty(actual);
    case "is_not_empty": return !empty(actual);
    case "greater_than":
    case "greater_or_equal":
    case "less_than":
    case "less_or_equal": {
      if (empty(actual) || empty(expected)) return false;
      const dateType = sourceField?.type;
      const dateA = asComparableDate(String(actual), dateType);
      const dateB = asComparableDate(String(expected), dateType);
      const a = DATE_FIELD_TYPES.includes(dateType) ? dateA : Number(actual);
      const b = DATE_FIELD_TYPES.includes(dateType) ? dateB : Number(expected);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
      if (operator === "greater_than") return a > b;
      if (operator === "greater_or_equal") return a >= b;
      if (operator === "less_than") return a < b;
      return a <= b;
    }
    default: return false;
  }
}

export function evaluateRule(rule, answers = {}, fieldsByKey = {}) {
  if (rule?.enabled === false || !Array.isArray(rule?.conditions) || rule.conditions.length === 0) return false;
  const outcomes = rule.conditions.map((condition) => {
    const field = fieldsByKey[condition.fieldKey];
    return compare(answers[condition.fieldKey], condition.operator, condition.value, field);
  });
  return String(rule.logic || "AND").toUpperCase() === "OR" ? outcomes.some(Boolean) : outcomes.every(Boolean);
}


/**
 * Shared row-scoped conditional schema (v1).
 *
 * Row rules are stored on their owning repeatable field as `rowRules`.
 * A rule's conditions and targetChildKey are resolved only against the child
 * schema and answer object of the same row. No cross-row or parent-answer
 * references are permitted by this contract.
 *
 * {
 *   id: string,
 *   enabled?: boolean,
 *   logic: "AND" | "OR",
 *   conditions: [{ childFieldKey: string, operator: RULE_OPERATORS[number], value?: unknown }],
 *   action: "show" | "hide" | "enable" | "disable",
 *   targetChildKey: string
 * }
 */
export const ROW_RULE_SCHEMA_VERSION = 1;
export const ROW_RULE_ACTIONS = ["show", "hide", "enable", "disable"];

export function validateRepeatableRowRules(group = {}) {
  const errors = [];
  if (group?.type !== "repeatable") {
    return [{ code: "row_rules_non_repeatable_parent", message: "Row rules require a repeatable parent field." }];
  }
  const children = Array.isArray(group.children) ? group.children : [];
  const childByKey = new Map();
  children.forEach((child) => {
    if (child?.key) childByKey.set(String(child.key), child);
  });
  const rules = group.rowRules ?? [];
  if (!Array.isArray(rules)) {
    return [{ code: "invalid_row_rules", message: "Repeatable rowRules must be an array." }];
  }
  const ids = new Set();
  rules.forEach((rule, index) => {
    const prefix = `Row rule ${index + 1}`;
    if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
      errors.push({ code: "invalid_row_rule", message: `${prefix} must be an object.` });
      return;
    }
    if (typeof rule.id !== "string" || !rule.id.trim() || ids.has(rule.id)) {
      errors.push({ code: "invalid_row_rule_id", message: `${prefix} needs a unique, non-empty ID.` });
    } else ids.add(rule.id);
    if (!["AND", "OR"].includes(String(rule.logic || "AND").toUpperCase())) {
      errors.push({ code: "invalid_row_rule_logic", message: `${prefix} logic must be AND or OR.` });
    }
    if (!ROW_RULE_ACTIONS.includes(rule.action)) {
      errors.push({ code: "invalid_row_rule_action", message: `${prefix} has an unsupported action.` });
    }
    if (typeof rule.targetChildKey !== "string" || !childByKey.has(rule.targetChildKey)) {
      errors.push({ code: "invalid_row_rule_target", message: `${prefix} targetChildKey must reference a child field in this group.` });
    }
    if (!Array.isArray(rule.conditions) || rule.conditions.length === 0) {
      errors.push({ code: "missing_row_rule_conditions", message: `${prefix} needs at least one condition.` });
      return;
    }
    rule.conditions.forEach((condition, conditionIndex) => {
      const conditionPrefix = `${prefix}, condition ${conditionIndex + 1}`;
      if (!condition || typeof condition !== "object" || Array.isArray(condition)) {
        errors.push({ code: "invalid_row_rule_condition", message: `${conditionPrefix} must be an object.` });
        return;
      }
      if (typeof condition.childFieldKey !== "string" || !childByKey.has(condition.childFieldKey)) {
        errors.push({ code: "invalid_row_rule_source", message: `${conditionPrefix} childFieldKey must reference a child field in this group.` });
      }
      if (!RULE_OPERATORS.includes(condition.operator)) {
        errors.push({ code: "invalid_row_rule_operator", message: `${conditionPrefix} has an unsupported operator.` });
      }
      if (["is_empty", "is_not_empty"].includes(condition.operator) && condition.value != null && condition.value !== "") {
        errors.push({ code: "unexpected_row_rule_value", message: `${conditionPrefix} must not include a comparison value for this operator.` });
      }
    });
  });
  return errors;
}

/**
 * Evaluate one row rule against one row only. Callers must first validate the
 * owning repeatable group's rowRules with validateRepeatableRowRules().
 */
export function evaluateRepeatableRowRule(rule, row = {}, children = []) {
  if (rule?.enabled === false || !Array.isArray(rule?.conditions) || !rule.conditions.length) return false;
  const fieldsByKey = Object.fromEntries((Array.isArray(children) ? children : [])
    .filter((child) => child?.key).map((child) => [child.key, child]));
  const outcomes = rule.conditions.map((condition) => {
    const source = fieldsByKey[condition.childFieldKey];
    if (!source || !RULE_OPERATORS.includes(condition.operator)) return false;
    return compare(row?.[condition.childFieldKey], condition.operator, condition.value, source);
  });
  return String(rule.logic || "AND").toUpperCase() === "OR"
    ? outcomes.some(Boolean)
    : outcomes.every(Boolean);
}


export function getRepeatableRowFieldState(group = {}, row = {}) {
  const children = Array.isArray(group.children) ? group.children : [];
  const state = Object.fromEntries(children.filter((child) => child?.key).map((child) => [
    child.key, { visible: true, enabled: true },
  ]));
  const rules = Array.isArray(group.rowRules) ? group.rowRules : [];
  const initialized = new Set();

  // Establish the same opt-in/opt-out baseline semantics used by form rules.
  rules.forEach((rule) => {
    if (!rule || rule.enabled === false) return;
    const key = rule.targetChildKey;
    if (!Object.hasOwn(state, key)) return;
    const property = ["show", "hide"].includes(rule.action) ? "visible"
      : ["enable", "disable"].includes(rule.action) ? "enabled" : null;
    if (!property) return;
    const token = `${key}:${property}`;
    if (initialized.has(token)) return;
    initialized.add(token);
    state[key][property] = ["show", "enable"].includes(rule.action) ? false : true;
  });

  // Last matching rule wins per property; visibility and enabled remain independent.
  rules.forEach((rule) => {
    if (!rule || rule.enabled === false || !Object.hasOwn(state, rule.targetChildKey)) return;
    if (!evaluateRepeatableRowRule(rule, row, children)) return;
    const target = state[rule.targetChildKey];
    if (rule.action === "show") target.visible = true;
    if (rule.action === "hide") target.visible = false;
    if (rule.action === "enable") target.enabled = true;
    if (rule.action === "disable") target.enabled = false;
  });
  return state;
}

export function collectActiveRepeatableRowAnswers(group = {}, row = {}) {
  const state = getRepeatableRowFieldState(group, row);
  const active = {};
  (Array.isArray(group.children) ? group.children : []).forEach((child) => {
    const key = child?.key;
    if (!key || !state[key]?.visible || !state[key]?.enabled) return;
    if (Object.prototype.hasOwnProperty.call(row || {}, key)) active[key] = row[key];
  });
  return active;
}

export function evaluateFormRules(form = {}, answers = {}) {
  const state = { fields: {}, pages: {}, navigation: null };
  const fieldsByKey = {};

  (Array.isArray(form.pages) ? form.pages : []).forEach((page) => {
    if (!page?.id) return;
    state.pages[page.id] = true;
    (Array.isArray(page.fields) ? page.fields : []).forEach((field) => {
      if (!field?.id) return;
      state.fields[field.id] = { visible: true, enabled: true };
      if (field.key) fieldsByKey[field.key] = field;
    });
  });

  const rules = (Array.isArray(form.rules) ? form.rules : [])
    .filter((rule) => rule && rule.enabled !== false);

  // Establish one deterministic baseline per target property. A "show"/"enable"
  // rule is opt-in (hidden/disabled until a matching rule enables it); a
  // "hide"/"disable" rule is opt-out (visible/enabled until a match disables it).
  // If both directions target the same property, the first saved rule defines
  // the baseline and the last matching rule in saved order wins.
  const initialized = new Set();
  rules.forEach((rule) => {
    const action = rule.action;
    const isPage = ["show_page", "hide_page", "navigate_page"].includes(action) ||
      rule.targetType === "page";
    const id = rule.targetId;
    if (id == null || id === "") return;

    let property;
    let initialValue;
    if (isPage && ["show_page", "hide_page"].includes(action)) {
      property = `page:${id}:visible`;
      initialValue = action === "show_page" ? false : true;
    } else if (!isPage && ["show", "hide"].includes(action)) {
      property = `field:${id}:visible`;
      initialValue = action === "show" ? false : true;
    } else if (!isPage && ["enable", "disable"].includes(action)) {
      property = `field:${id}:enabled`;
      initialValue = action === "enable" ? false : true;
    } else {
      return;
    }

    if (initialized.has(property)) return;
    initialized.add(property);
    if (property.startsWith("page:") && Object.hasOwn(state.pages, id)) {
      state.pages[id] = initialValue;
    } else if (property.startsWith("field:") && state.fields[id]) {
      const key = property.endsWith(":enabled") ? "enabled" : "visible";
      state.fields[id][key] = initialValue;
    }
  });

  // Apply matching rules in their persisted order. For any one target property,
  // the last matching rule is authoritative. Different properties remain independent.
  rules.forEach((rule) => {
    if (!evaluateRule(rule, answers, fieldsByKey)) return;

    const action = rule.action;
    const id = rule.targetId;
    const isPage = ["show_page", "hide_page", "navigate_page"].includes(action) ||
      rule.targetType === "page";

    if (isPage) {
      if (!Object.hasOwn(state.pages, id)) return;
      if (action === "hide_page") state.pages[id] = false;
      if (action === "show_page") state.pages[id] = true;
      if (action === "navigate_page") state.navigation = id;
      return;
    }

    if (!state.fields[id]) return;
    if (action === "hide") state.fields[id].visible = false;
    if (action === "show") state.fields[id].visible = true;
    if (action === "disable") state.fields[id].enabled = false;
    if (action === "enable") state.fields[id].enabled = true;
  });

  // A navigation instruction must never point at a page that is hidden after
  // all visibility rules have been resolved.
  if (state.navigation && state.pages[state.navigation] === false) {
    state.navigation = null;
  }

  return state;
}

/**
 * Resolve the next visible page after the current page.
 *
 * Conditional navigation is a forward-only jump: it may skip visible pages,
 * but it cannot send a respondent backwards or trap them on the same page.
 * Hidden/missing targets are absent from visiblePages and therefore ignored.
 * Both preview surfaces use this helper so their transition semantics stay aligned.
 */
/**
 * Keep the respondent on the same page by ID when the visible page list
 * changes. If that page disappears, select the page now occupying its former
 * position (or the last remaining page); return -1 when no pages remain.
 */
export function resolveVisiblePageIndex(previousPages = [], visiblePages = [], currentIndex = 0) {
  if (!Array.isArray(visiblePages) || visiblePages.length === 0) return -1;
  const safeIndex = Math.min(Math.max(Number.isInteger(currentIndex) ? currentIndex : 0, 0),
    Math.max((Array.isArray(previousPages) ? previousPages.length : 0) - 1, 0));
  const previousId = previousPages?.[safeIndex]?.id;
  if (previousId != null) {
    const preservedIndex = visiblePages.findIndex((page) => page?.id === previousId);
    if (preservedIndex >= 0) return preservedIndex;
  }
  return Math.min(safeIndex, visiblePages.length - 1);
}

export function resolveNextPageIndex(visiblePages = [], currentIndex = 0, navigationTargetId = null) {
  if (!Array.isArray(visiblePages) || visiblePages.length === 0) return -1;

  const safeCurrentIndex = Math.min(
    Math.max(Number.isInteger(currentIndex) ? currentIndex : 0, 0),
    visiblePages.length - 1,
  );

  if (navigationTargetId != null && navigationTargetId !== "") {
    const targetIndex = visiblePages.findIndex((page) => page?.id === navigationTargetId);
    if (targetIndex > safeCurrentIndex) return targetIndex;
  }

  return safeCurrentIndex < visiblePages.length - 1 ? safeCurrentIndex + 1 : -1;
}

export function validateFormSchema(form = {}) {
  const errors = [];
  const pages = Array.isArray(form.pages) ? form.pages : [];
  const allFields = pages.flatMap((page) => page.fields || []);
  const keys = new Map();
  const fieldIds = new Set();
  const pageIds = new Set();

  pages.forEach((page) => {
    if (!page.id || pageIds.has(page.id)) errors.push({ code: "duplicate_page_id", message: `Page "${page.title || "Untitled"}" has a missing or duplicate ID.` });
    pageIds.add(page.id);
  });

  allFields.forEach((field) => {
    if (!field.id || fieldIds.has(field.id)) errors.push({ code: "duplicate_field_id", message: `"${field.label || field.type}" has a missing or duplicate field ID.`, fieldId: field.id });
    fieldIds.add(field.id);
    if (!PRESENTATION_FIELD_TYPES.includes(field.type)) {
      if (!field.key?.trim()) errors.push({ code: "missing_key", message: `"${field.label || field.type}" is missing a field key.`, fieldId: field.id });
      else if (keys.has(field.key)) errors.push({ code: "duplicate_key", message: `Duplicate field key "${field.key}".`, fieldId: field.id });
      else keys.set(field.key, field);
    }
    if (CHOICE_FIELD_TYPES.includes(field.type)) {
      const options = Array.isArray(field.options) ? field.options : [];
      if (!options.length) errors.push({ code: "missing_options", message: `${field.label} needs at least one option.`, fieldId: field.id });
      const normalized = options.map((option) => String(typeof option === "object" ? option.value ?? option.label ?? "" : option));
      if (new Set(normalized).size !== normalized.length) errors.push({ code: "duplicate_options", message: `${field.label} contains duplicate option values.`, fieldId: field.id });
    }
    if (field.validation?.pattern) {
      try { new RegExp(field.validation.pattern); }
      catch { errors.push({ code: "invalid_pattern", message: `${field.label}: validation pattern is not a valid regular expression.`, fieldId: field.id }); }
    }
    const v = field.validation || {};
    if (v.minLength !== "" && v.minLength != null && Number(v.minLength) < 0) errors.push({ code: "invalid_min_length", message: `${field.label}: minimum length cannot be negative.`, fieldId: field.id });
    if (v.minLength != null && v.minLength !== "" && (!Number.isFinite(Number(v.minLength)) || Number(v.minLength) < 0)) errors.push({ code: "invalid_min_length", message: `${field.label}: minimum length must be a non-negative number.`, fieldId: field.id });
    if (v.maxLength != null && v.maxLength !== "" && (!Number.isFinite(Number(v.maxLength)) || Number(v.maxLength) < 0)) errors.push({ code: "invalid_max_length", message: `${field.label}: maximum length must be a non-negative number.`, fieldId: field.id });
    if (v.minLength != null && v.maxLength != null && v.minLength !== "" && v.maxLength !== "" && Number(v.minLength) > Number(v.maxLength)) errors.push({ code: "invalid_length_range", message: `${field.label}: minimum length cannot exceed maximum length.`, fieldId: field.id });
    if (v.min != null && v.min !== "" && !Number.isFinite(Number(v.min))) errors.push({ code: "invalid_min_value", message: `${field.label}: minimum value must be numeric.`, fieldId: field.id });
    if (v.max != null && v.max !== "" && !Number.isFinite(Number(v.max))) errors.push({ code: "invalid_max_value", message: `${field.label}: maximum value must be numeric.`, fieldId: field.id });
    if (v.min != null && v.max != null && v.min !== "" && v.max !== "" && Number(v.min) > Number(v.max)) errors.push({ code: "invalid_numeric_range", message: `${field.label}: minimum value cannot exceed maximum value.`, fieldId: field.id });
    if (v.minDate && v.maxDate && v.minDate > v.maxDate) errors.push({ code: "invalid_date_range", message: `${field.label}: earliest date cannot be after latest date.`, fieldId: field.id });
    if (FILE_FIELD_TYPES.includes(field.type)) {
      if (field.maxFileSizeMb != null && Number(field.maxFileSizeMb) <= 0) errors.push({ code: "invalid_file_size", message: `${field.label}: maximum file size must be greater than zero.`, fieldId: field.id });
      if (field.multipleFiles && Number(field.maxFiles || 1) < 1) errors.push({ code: "invalid_file_count", message: `${field.label}: maximum file count must be at least one.`, fieldId: field.id });
    }
    if (field.type === "repeatable") {
      validateRepeatableRowRules(field).forEach((rowRuleError) => {
        errors.push({ ...rowRuleError, message: `${field.label || "Repeatable group"}: ${rowRuleError.message}`, fieldId: field.id });
      });
      const childKeys = new Set();
      (field.children || []).forEach((child) => {
        if (!child.key?.trim() || childKeys.has(child.key)) errors.push({ code: "invalid_repeatable_child_key", message: `${field.label}: nested field keys must be present and unique.`, fieldId: field.id });
        childKeys.add(child.key);
      });
      if (Number(field.minItems ?? 0) < 0 || Number(field.maxItems ?? 0) < Number(field.minItems ?? 0)) errors.push({ code: "invalid_repeatable_range", message: `${field.label}: repeatable item limits are invalid.`, fieldId: field.id });
    }
  });

  const sectionIds = new Set(allFields.filter((field) => field.type === "section").map((field) => field.id));
  allFields.forEach((field) => {
    if (field.sectionId && !sectionIds.has(field.sectionId)) errors.push({ code: "missing_section", message: `${field.label}: selected section no longer exists.`, fieldId: field.id });
  });

  const ruleIds = new Set();
  const navigationEdges = new Map();
  const pageByFieldKey = new Map();
  pages.forEach((page) => {
    (page.fields || []).forEach((field) => {
      if (field.key) pageByFieldKey.set(field.key, page.id);
    });
  });

  (form.rules || []).forEach((rule, ruleIndex) => {
    if (!rule || typeof rule !== "object") {
      errors.push({ code: "invalid_rule", message: `Conditional rule ${ruleIndex + 1} is invalid.` });
      return;
    }
    const name = rule.name || `Conditional rule ${ruleIndex + 1}`;
    if (!rule.id || ruleIds.has(rule.id)) {
      errors.push({ code: "duplicate_rule_id", message: `${name}: rule ID is missing or duplicated.` });
    }
    if (rule.id) ruleIds.add(rule.id);
    if (rule.enabled !== false && (!Array.isArray(rule.conditions) || rule.conditions.length === 0)) {
      errors.push({ code: "missing_conditions", message: `${name}: add at least one condition.` });
    }
    if (rule.enabled !== false && !["AND", "OR"].includes(String(rule.logic || "AND").toUpperCase())) {
      errors.push({ code: "invalid_rule_logic", message: `${name}: logic must be AND or OR.` });
    }
    if (!RULE_ACTIONS.includes(rule.action)) errors.push({ code: "unsupported_action", message: `${name}: unsupported action "${rule.action}".` });
    const isPageAction = ["show_page", "hide_page", "navigate_page"].includes(rule.action);
    if (isPageAction && rule.targetType && rule.targetType !== "page") errors.push({ code: "invalid_rule_target", message: `${name}: page actions must target a page.` });
    if (!isPageAction && rule.targetType && rule.targetType !== "field") errors.push({ code: "invalid_rule_target", message: `${name}: field actions must target a field or section.` });
    if (rule.targetId == null || String(rule.targetId).trim() === "") errors.push({ code: "missing_rule_target", message: `${name}: choose a target for this rule.` });
    (rule.conditions || []).forEach((condition, conditionIndex) => {
      const fieldKey = typeof condition?.fieldKey === "string" ? condition.fieldKey.trim() : "";
      const source = keys.get(fieldKey);
      if (!fieldKey || !source) {
        errors.push({ code: "missing_reference", message: `${name}: condition ${conditionIndex + 1} references a missing or blank field key.` });
      }
      if (!RULE_OPERATORS.includes(condition?.operator)) {
        errors.push({ code: "unsupported_operator", message: `${name}: unsupported operator "${condition?.operator ?? ""}".` });
      }
      if (NUMERIC_OPERATORS.includes(condition?.operator) && source && !["number", "date", "datetime", "datetime-local", "time"].includes(source.type)) {
        errors.push({ code: "incompatible_operator", message: `${name}: ${condition.operator.replaceAll("_", " ")} is not supported for ${source.label}.` });
      }
      if (["contains", "not_contains"].includes(condition?.operator) && source && !["text", "textarea", "email", "phone", "select", "radio", "checkboxes", "multiselect", "multi_select"].includes(source.type)) {
        errors.push({ code: "incompatible_operator", message: `${name}: ${condition.operator.replaceAll("_", " ")} is not supported for ${source.label}.` });
      }
    });
    const pageTarget = rule.targetType === "page" || isPageAction;
    if (pageTarget && !pageIds.has(rule.targetId)) errors.push({ code: "missing_page_target", message: `${name}: target page no longer exists.` });
    if (!pageTarget && !fieldIds.has(rule.targetId)) errors.push({ code: "missing_field_target", message: `${name}: target field no longer exists.` });
    if (rule.action === "navigate_page" && pageTarget && pageIds.has(rule.targetId)) {
      (rule.conditions || []).forEach((condition) => {
        const sourcePageId = pageByFieldKey.get(condition?.fieldKey);
        if (!sourcePageId) return;
        if (!navigationEdges.has(sourcePageId)) navigationEdges.set(sourcePageId, []);
        navigationEdges.get(sourcePageId).push({ targetPageId: rule.targetId, ruleName: name });
      });
    }
  });

  // Detect multi-rule page-navigation cycles (A -> B -> A), not just a
  // navigation rule whose trigger happens to live on its own destination page.
  const visiting = new Set();
  const visited = new Set();
  const reportedCycles = new Set();
  const visitPage = (pageId, path = []) => {
    if (visiting.has(pageId)) {
      const cycleStart = path.indexOf(pageId);
      const cycle = [...path.slice(Math.max(cycleStart, 0)), pageId].join(" -> ");
      if (!reportedCycles.has(cycle)) {
        reportedCycles.add(cycle);
        errors.push({ code: "navigation_cycle", message: `Conditional page navigation contains a cycle (${cycle}). Review the rules to prevent navigation loops.` });
      }
      return;
    }
    if (visited.has(pageId)) return;
    visiting.add(pageId);
    (navigationEdges.get(pageId) || []).forEach((edge) => visitPage(edge.targetPageId, [...path, pageId]));
    visiting.delete(pageId);
    visited.add(pageId);
  };
  pageIds.forEach((pageId) => visitPage(pageId));

  return errors;
}

function validateFileValue(field, value) {
  const files = Array.isArray(value) ? value : [value];
  const maxFiles = field.multipleFiles ? Number(field.maxFiles || 1) : 1;
  if (files.length > maxFiles) return [`Select no more than ${maxFiles} file(s).`];
  const maxBytes = Number(field.maxFileSizeMb || 10) * 1024 * 1024;
  const configuredTypes = Array.isArray(field.allowedTypes) ? field.allowedTypes : [];
  const allowed = (configuredTypes.length ? configuredTypes : field.type === "image" ? ["image/*"] : field.type === "pdf" ? [".pdf", "application/pdf"] : [])
    .map((type) => String(type).toLowerCase().trim());
  const errors = [];
  files.forEach((file) => {
    if (!file || typeof file !== "object") { errors.push("The selected file is invalid."); return; }
    if (Number(file.size) > maxBytes) errors.push(`${file.name || "File"} exceeds the ${field.maxFileSizeMb || 10} MB limit.`);
    if (allowed.length) {
      const name = String(file.name || "").toLowerCase();
      const mime = String(file.type || "").toLowerCase();
      const accepted = allowed.some((rule) => rule.startsWith(".") ? name.endsWith(rule) : rule.endsWith("/*") ? mime.startsWith(rule.slice(0, -1)) : mime === rule);
      if (!accepted) errors.push(`${file.name || "File"} is not an allowed file type.`);
    }
  });
  return [...new Set(errors)];
}

export function validateFieldValue(field, value) {
  const validation = field.validation || {};
  const errors = [];
  const blank = empty(value);
  if (field.required) {
    const requiredMissing = field.type === "checkbox" ? value !== true : blank;
    if (requiredMissing) errors.push(validation.requiredMessage || `${field.label || "This field"} is required.`);
  }
  if (blank && field.type !== "repeatable") return errors;

  if (field.type === "checkbox" && typeof value !== "boolean") errors.push("Select a valid checkbox value.");
  if (CHOICE_FIELD_TYPES.includes(field.type)) {
    const options = (field.options || []).map((option) => String(typeof option === "object" ? option.value ?? option.label ?? "" : option));
    const selected = Array.isArray(value) ? value : [value];
    if (field.type === "select" || field.type === "radio") {
      if (!options.includes(String(value))) errors.push("Select a valid option.");
    } else if (selected.some((item) => !options.includes(String(item)))) errors.push("One or more selected options are invalid.");
  }

  const stringValue = typeof value === "string" ? value : String(value);
  if (["text", "textarea", "email", "phone", "signature"].includes(field.type)) {
    if (validation.minLength != null && validation.minLength !== "" && stringValue.length < Number(validation.minLength)) errors.push(validation.minLengthMessage || `Enter at least ${validation.minLength} characters.`);
    if (validation.maxLength != null && validation.maxLength !== "" && stringValue.length > Number(validation.maxLength)) errors.push(validation.maxLengthMessage || `Enter no more than ${validation.maxLength} characters.`);
    if (validation.pattern) {
      try {
        if (!new RegExp(validation.pattern).test(stringValue)) errors.push(validation.patternMessage || "The value format is invalid.");
      } catch {
        errors.push("This field has an invalid validation pattern. Contact the form administrator.");
      }
    }
  }
  if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(stringValue)) errors.push(validation.formatMessage || "Enter a valid email address.");
  if (field.type === "phone" && !/^[+]?[(\d][\d\s().-]{4,}$/.test(stringValue.trim())) errors.push(validation.formatMessage || "Enter a valid phone number.");
  if (field.type === "number") {
    const number = Number(value);
    if (!Number.isFinite(number)) errors.push("Enter a valid number.");
    else {
      if (validation.min != null && validation.min !== "" && number < Number(validation.min)) errors.push(validation.minMessage || `Value must be at least ${validation.min}.`);
      if (validation.max != null && validation.max !== "" && number > Number(validation.max)) errors.push(validation.maxMessage || `Value must be no more than ${validation.max}.`);
    }
  }
  if (["date", "datetime", "datetime-local"].includes(field.type)) {
    const normalizedDateType = field.type === "datetime-local" ? "datetime" : field.type;
    const parsed = asComparableDate(stringValue, normalizedDateType);
    if (!Number.isFinite(parsed)) errors.push(validation.formatMessage || "Enter a valid date and time.");
    else {
      const min = validation.minDate ? asComparableDate(validation.minDate, "date") : NaN;
      const max = validation.maxDate ? asComparableDate(validation.maxDate, "date") : NaN;
      if (Number.isFinite(min) && parsed < min) errors.push(`Date must be on or after ${validation.minDate}.`);
      if (Number.isFinite(max) && parsed > max + (["date", "datetime", "datetime-local"].includes(field.type) ? 86399999 : 0)) errors.push(`Date must be on or before ${validation.maxDate}.`);
    }
  }
  if (field.type === "time") {
    const validTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(stringValue);
    if (!validTime) errors.push(validation.formatMessage || "Enter a valid time.");
    else {
      if (validation.minTime && stringValue < String(validation.minTime)) errors.push(validation.minTimeMessage || `Time must be at or after ${validation.minTime}.`);
      if (validation.maxTime && stringValue > String(validation.maxTime)) errors.push(validation.maxTimeMessage || `Time must be at or before ${validation.maxTime}.`);
    }
  }
  if (FILE_FIELD_TYPES.includes(field.type)) errors.push(...validateFileValue(field, value));
  if (field.type === "address") {
    const configuredParts = Array.isArray(field.addressFields) && field.addressFields.length
      ? field.addressFields
      : ["street", "city", "region", "postal_code", "country"];
    const parts = [...new Set(configuredParts.filter((part) => typeof part === "string" && part.trim()))];

    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      errors.push("Enter a valid address.");
    } else {
      // Accept common legacy address-key aliases when validating saved answers.
      // The configured schema key remains the preferred value.
      const aliases = {
        street: ["street_address", "address_line_1", "line1"],
        street_address: ["street", "address_line_1", "line1"],
        address_line_1: ["street", "street_address", "line1"],
        address_line_2: ["line2"],
        region: ["state", "province"],
        state: ["region", "province"],
        province: ["region", "state"],
        postal_code: ["postalCode", "zip_code", "zip"],
        postalCode: ["postal_code", "zip_code", "zip"],
        zip_code: ["postal_code", "postalCode", "zip"],
        zip: ["postal_code", "postalCode", "zip_code"],
      };
      const readPart = (part) => {
        const candidates = [part, ...(aliases[part] || [])];
        for (const key of candidates) {
          const candidate = value[key];
          if (candidate !== undefined && candidate !== null && String(candidate).trim() !== "") {
            return String(candidate).trim();
          }
        }
        return "";
      };

      if (field.required && parts.some((part) => !readPart(part))) {
        errors.push("Complete all address fields.");
      }
    }
  }
  if (field.type === "repeatable") {
    if (!blank && !Array.isArray(value)) errors.push("Enter a valid list of items.");
    else {
      const rows = Array.isArray(value) ? value : [];
      const min = Number(field.minItems ?? 0);
      const max = Number(field.maxItems || 5);
      if (rows.length < min) errors.push(`Add at least ${min} item(s).`);
      if (rows.length > max) errors.push(`Add no more than ${max} item(s).`);
      rows.forEach((row, index) => {
        const rowState = getRepeatableRowFieldState(field, row || {});
        (field.children || []).forEach((child, childIndex) => {
          const childKey = child.key || child.id || `child_${childIndex + 1}`;
          const status = rowState[childKey] || { visible: true, enabled: true };
          if (!status.visible || !status.enabled) return;
          const childErrors = validateFieldValue(child, row?.[childKey]);
          childErrors.forEach((message) => errors.push(`Item ${index + 1} — ${child.label || `Field ${childIndex + 1}`}: ${message}`));
        });
      });
    }
  }
  return [...new Set(errors)];
}

/**
 * Resolve a field's effective state through its complete section ancestry.
 * A child is active only when it and every containing section are visible
 * and enabled. A visited set protects malformed cyclic section references.
 */
export function getEffectiveFieldState(field, fields = [], ruleState = null) {
  const byId = new Map((Array.isArray(fields) ? fields : []).filter((item) => item?.id).map((item) => [item.id, item]));
  const own = ruleState?.fields?.[field?.id] || { visible: true, enabled: true };
  let visible = own.visible !== false;
  let enabled = own.enabled !== false;
  let parentId = field?.sectionId;
  const visited = new Set(field?.id ? [field.id] : []);

  while (parentId) {
    if (visited.has(parentId)) return { visible: false, enabled: false };
    visited.add(parentId);
    const parent = byId.get(parentId);
    if (!parent || parent.type !== "section") return { visible: false, enabled: false };
    const parentState = ruleState?.fields?.[parentId] || { visible: true, enabled: true };
    visible = visible && parentState.visible !== false;
    enabled = enabled && parentState.enabled !== false;
    parentId = parent.sectionId;
  }

  return { visible, enabled };
}

export function validatePage(page, answers = {}, ruleState = null) {
  const errors = {};
  // A conditionally hidden page must never block navigation or submission,
  // even when this validator is called outside the preview's visible-page loop.
  if (!page || ruleState?.pages?.[page.id] === false) return errors;
  const fields = page.fields || [];
  fields.forEach((field) => {
    if (PRESENTATION_FIELD_TYPES.includes(field.type)) return;
    const status = getEffectiveFieldState(field, fields, ruleState);
    if (!status.visible || !status.enabled) return;
    const key = field.key || field.id;
    if (!key) return;
    const messages = validateFieldValue(field, answers[key]);
    if (messages.length) errors[key] = messages;
  });
  return errors;
}

/**
 * Return only respondent answers that belong to visible, enabled input fields.
 * Presentation fields and fields inside hidden/disabled sections are excluded.
 */
export function collectActiveAnswers(form, answers = {}, ruleState = null) {
  const active = {};
  (form?.pages || []).forEach((page) => {
    if (ruleState?.pages?.[page.id] === false) return;
    const fields = page.fields || [];
    fields.forEach((field) => {
      if (PRESENTATION_FIELD_TYPES.includes(field.type)) return;
      const key = field.key || field.id;
      if (!key || !Object.prototype.hasOwnProperty.call(answers, key)) return;
      const status = getEffectiveFieldState(field, fields, ruleState);
      if (status.visible && status.enabled) {
        if (field.type === "repeatable" && Array.isArray(answers[key])) {
          active[key] = answers[key].map((row) => collectActiveRepeatableRowAnswers(field, row || {}));
        } else active[key] = answers[key];
      }
    });
  });
  return active;
}
