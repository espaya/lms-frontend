export const STORAGE_KEY = "firstaccess.form-builder.draft.v1";

export const makeId = () =>
  `field_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

export const makePage = (number = 1) => ({
  id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  title: `Page ${number}`,
  description: "",
  fields: [],
});

export const clone = (value) => JSON.parse(JSON.stringify(value));

export function createField(type, defaults) {
  const fieldDefaults = clone(defaults[type] || defaults.text);
  return {
    id: makeId(),
    type,
    key: `${type}_${Math.random().toString(36).slice(2, 7)}`,
    columnSpan: 12,
    ...fieldDefaults,
    helpText: fieldDefaults.helpText || "",
  };
}

export const PRESENTATION_FIELD_TYPES = [
  "heading", "paragraph", "divider", "section", "pagebreak",
];

export const RULE_SOURCE_FIELD_TYPES = [
  "text", "textarea", "email", "phone", "number", "select", "radio",
  "checkbox", "checkboxes", "multiselect", "multi_select", "date", "time", "datetime", "datetime-local",
];
