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
const CHOICE_FIELD_TYPES = ["select", "radio", "checkboxes", "multiselect"];
const FILE_FIELD_TYPES = ["file", "image", "pdf"];
const DATE_FIELD_TYPES = ["date", "datetime", "time"];
const NUMERIC_OPERATORS = ["greater_than", "greater_or_equal", "less_than", "less_or_equal"];
const empty = (value) => {
  if (value === undefined || value === null || value === "") return true;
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
  if (type === "datetime") {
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

export function evaluateFormRules(form = {}, answers = {}) {
  const state = { fields: {}, pages: {}, navigation: null };
  const fieldsByKey = {};
  (form.pages || []).forEach((page) => {
    state.pages[page.id] = true;
    (page.fields || []).forEach((field) => {
      state.fields[field.id] = { visible: true, enabled: true };
      if (field.key) fieldsByKey[field.key] = field;
    });
  });

  const rules = (form.rules || []).filter((rule) => rule.enabled !== false);
  // Establish the inverse/default state for conditional show/enable rules first.
  rules.forEach((rule) => {
    const pageTarget = rule.targetType === "page" || ["show_page", "hide_page", "navigate_page"].includes(rule.action);
    if (pageTarget && rule.action === "show_page" && Object.hasOwn(state.pages, rule.targetId)) state.pages[rule.targetId] = false;
    if (!pageTarget && state.fields[rule.targetId]) {
      if (rule.action === "show") state.fields[rule.targetId].visible = false;
      if (rule.action === "enable") state.fields[rule.targetId].enabled = false;
    }
  });

  // Rules are intentionally applied in saved order; when multiple rules target one property,
  // the last matching rule is authoritative. This keeps behaviour deterministic.
  rules.forEach((rule) => {
    if (!evaluateRule(rule, answers, fieldsByKey)) return;
    const pageTarget = rule.targetType === "page" || ["show_page", "hide_page", "navigate_page"].includes(rule.action);
    const id = rule.targetId;
    if (pageTarget) {
      if (!Object.hasOwn(state.pages, id)) return;
      if (rule.action === "hide_page") state.pages[id] = false;
      if (rule.action === "show_page") state.pages[id] = true;
      if (rule.action === "navigate_page") state.navigation = id;
      return;
    }
    if (!state.fields[id]) return;
    if (rule.action === "hide") state.fields[id].visible = false;
    if (rule.action === "show") state.fields[id].visible = true;
    if (rule.action === "disable") state.fields[id].enabled = false;
    if (rule.action === "enable") state.fields[id].enabled = true;
  });
  return state;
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
    if (v.minLength != null && v.maxLength != null && v.minLength !== "" && v.maxLength !== "" && Number(v.minLength) > Number(v.maxLength)) errors.push({ code: "invalid_length_range", message: `${field.label}: minimum length cannot exceed maximum length.`, fieldId: field.id });
    if (v.min != null && v.max != null && v.min !== "" && v.max !== "" && Number(v.min) > Number(v.max)) errors.push({ code: "invalid_numeric_range", message: `${field.label}: minimum value cannot exceed maximum value.`, fieldId: field.id });
    if (v.minDate && v.maxDate && v.minDate > v.maxDate) errors.push({ code: "invalid_date_range", message: `${field.label}: earliest date cannot be after latest date.`, fieldId: field.id });
    if (FILE_FIELD_TYPES.includes(field.type)) {
      if (field.maxFileSizeMb != null && Number(field.maxFileSizeMb) <= 0) errors.push({ code: "invalid_file_size", message: `${field.label}: maximum file size must be greater than zero.`, fieldId: field.id });
      if (field.multipleFiles && Number(field.maxFiles || 1) < 1) errors.push({ code: "invalid_file_count", message: `${field.label}: maximum file count must be at least one.`, fieldId: field.id });
    }
    if (field.type === "repeatable") {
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

  (form.rules || []).forEach((rule) => {
    const name = rule.name || "Conditional rule";
    if (!Array.isArray(rule.conditions) || rule.conditions.length === 0) errors.push({ code: "missing_conditions", message: `${name}: add at least one condition.` });
    if (!["AND", "OR"].includes(String(rule.logic || "AND").toUpperCase())) errors.push({ code: "invalid_rule_logic", message: `${name}: logic must be AND or OR.` });
    if (!RULE_ACTIONS.includes(rule.action)) errors.push({ code: "unsupported_action", message: `${name}: unsupported action "${rule.action}".` });
    const isPageAction = ["show_page", "hide_page", "navigate_page"].includes(rule.action);
    if (isPageAction && rule.targetType === "field") errors.push({ code: "invalid_rule_target", message: `${name}: page actions must target a page.` });
    if (["show", "hide", "enable", "disable"].includes(rule.action) && rule.targetType === "page") errors.push({ code: "invalid_rule_target", message: `${name}: field actions must target a field or section.` });
    (rule.conditions || []).forEach((condition) => {
      const source = keys.get(condition.fieldKey);
      if (!source) errors.push({ code: "missing_reference", message: `${name}: condition references missing field key "${condition.fieldKey}".` });
      if (!RULE_OPERATORS.includes(condition.operator)) errors.push({ code: "unsupported_operator", message: `${name}: unsupported operator "${condition.operator}".` });
      if (NUMERIC_OPERATORS.includes(condition.operator) && source && !["number", "date", "datetime", "time"].includes(source.type)) errors.push({ code: "incompatible_operator", message: `${name}: ${condition.operator.replaceAll("_", " ")} is not supported for ${source.label}.` });
    });
    const pageTarget = rule.targetType === "page" || isPageAction;
    if (pageTarget && !pageIds.has(rule.targetId)) errors.push({ code: "missing_page_target", message: `${name}: target page no longer exists.` });
    if (!pageTarget && !fieldIds.has(rule.targetId)) errors.push({ code: "missing_field_target", message: `${name}: target field no longer exists.` });
    if (rule.action === "navigate_page" && rule.targetId) {
      const target = pages.find((page) => page.id === rule.targetId);
      const sourceKeys = (rule.conditions || []).map((condition) => condition.fieldKey);
      if (target?.fields?.some((field) => sourceKeys.includes(field.key))) errors.push({ code: "navigation_cycle", message: `${name}: navigation target contains one of its own trigger fields; review for a navigation loop.` });
    }
  });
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
  if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(stringValue)) errors.push("Enter a valid email address.");
  if (field.type === "phone" && !/^[+]?[(\d][\d\s().-]{4,}$/.test(stringValue.trim())) errors.push("Enter a valid phone number.");
  if (field.type === "number") {
    const number = Number(value);
    if (!Number.isFinite(number)) errors.push("Enter a valid number.");
    else {
      if (validation.min != null && validation.min !== "" && number < Number(validation.min)) errors.push(validation.minMessage || `Value must be at least ${validation.min}.`);
      if (validation.max != null && validation.max !== "" && number > Number(validation.max)) errors.push(validation.maxMessage || `Value must be no more than ${validation.max}.`);
    }
  }
  if (field.type === "date" || field.type === "datetime") {
    const parsed = asComparableDate(stringValue, field.type);
    if (!Number.isFinite(parsed)) errors.push("Enter a valid date and time.");
    else {
      const min = validation.minDate ? asComparableDate(validation.minDate, "date") : NaN;
      const max = validation.maxDate ? asComparableDate(validation.maxDate, "date") : NaN;
      if (Number.isFinite(min) && parsed < min) errors.push(`Date must be on or after ${validation.minDate}.`);
      if (Number.isFinite(max) && parsed > max + (field.type === "date" || field.type === "datetime" ? 86399999 : 0)) errors.push(`Date must be on or before ${validation.maxDate}.`);
    }
  }
  if (field.type === "time" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(stringValue)) errors.push("Enter a valid time.");
  if (FILE_FIELD_TYPES.includes(field.type)) errors.push(...validateFileValue(field, value));
  if (field.type === "address") {
    const parts = field.addressFields || ["street", "city", "region", "postal_code", "country"];
    if (typeof value !== "object" || Array.isArray(value)) errors.push("Enter a valid address.");
    else if (field.required && parts.some((part) => !String(value[part] || "").trim())) errors.push("Complete all address fields.");
  }
  if (field.type === "repeatable") {
    if (!blank && !Array.isArray(value)) errors.push("Enter a valid list of items.");
    else {
      const rows = Array.isArray(value) ? value : [];
      const min = Number(field.minItems ?? 0);
      const max = Number(field.maxItems || 5);
      if (rows.length < min) errors.push(`Add at least ${min} item(s).`);
      if (rows.length > max) errors.push(`Add no more than ${max} item(s).`);
      rows.forEach((row, index) => (field.children || []).forEach((child) => {
        const childErrors = validateFieldValue(child, row?.[child.key]);
        childErrors.forEach((message) => errors.push(`Item ${index + 1}: ${message}`));
      }));
    }
  }
  return [...new Set(errors)];
}

export function validatePage(page, answers = {}, ruleState = null) {
  const errors = {};
  const fields = page?.fields || [];
  const sections = new Map(
    fields.filter((field) => field.type === "section").map((field) => [
      field.id,
      ruleState?.fields?.[field.id] || { visible: true, enabled: true },
    ]),
  );

  fields.forEach((field) => {
    if (PRESENTATION_FIELD_TYPES.includes(field.type)) return;
    const status = ruleState?.fields?.[field.id] || { visible: true, enabled: true };
    const parent = field.sectionId ? sections.get(field.sectionId) : null;
    if (!status.visible || !status.enabled || (parent && (!parent.visible || !parent.enabled))) return;
    const messages = validateFieldValue(field, answers[field.key]);
    if (messages.length) errors[field.key] = messages;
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
    const sections = new Map(
      fields.filter((field) => field.type === "section").map((field) => [
        field.id,
        ruleState?.fields?.[field.id] || { visible: true, enabled: true },
      ]),
    );
    fields.forEach((field) => {
      if (PRESENTATION_FIELD_TYPES.includes(field.type)) return;
      const key = field.key || field.id;
      if (!key || !Object.prototype.hasOwnProperty.call(answers, key)) return;
      const own = ruleState?.fields?.[field.id] || { visible: true, enabled: true };
      const parent = field.sectionId ? sections.get(field.sectionId) : null;
      if (own.visible && own.enabled && (!parent || (parent.visible && parent.enabled))) {
        active[key] = answers[key];
      }
    });
  });
  return active;
}
