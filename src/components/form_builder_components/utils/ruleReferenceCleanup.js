const PAGE_ACTIONS = new Set(["show_page", "hide_page", "navigate_page"]);

function conditionReferencesField(condition, fieldRefs) {
  if (!condition || typeof condition !== "object") return false;
  return [condition.fieldKey, condition.fieldId, condition.sourceFieldId, condition.field]
    .some((reference) => reference != null && fieldRefs.has(String(reference)));
}

/** Remove rules that depend on, or target, a deleted field. */
export function cleanupRulesForDeletedField(rules = [], field = {}) {
  const fieldRefs = new Set([field.id, field.key]
    .filter((value) => value != null && value !== "").map(String));
  if (!fieldRefs.size) return Array.isArray(rules) ? rules : [];

  return (Array.isArray(rules) ? rules : []).filter((rule) => {
    const isPageAction = PAGE_ACTIONS.has(rule?.action) || rule?.targetType === "page";
    if (!isPageAction && fieldRefs.has(String(rule?.targetId ?? ""))) return false;
    const conditions = Array.isArray(rule?.conditions) ? rule.conditions : [];
    return !conditions.some((condition) => conditionReferencesField(condition, fieldRefs));
  });
}

/** Remove rules targeting a deleted page and rules referencing its fields. */
export function cleanupRulesForDeletedPage(rules = [], pageId, deletedFields = []) {
  const deletedFieldRefs = new Set((Array.isArray(deletedFields) ? deletedFields : [])
    .flatMap((field) => [field?.id, field?.key])
    .filter((value) => value != null && value !== "").map(String));

  return (Array.isArray(rules) ? rules : []).filter((rule) => {
    const isPageAction = PAGE_ACTIONS.has(rule?.action) || rule?.targetType === "page";
    if (isPageAction && String(rule?.targetId ?? "") === String(pageId)) return false;
    if (!isPageAction && deletedFieldRefs.has(String(rule?.targetId ?? ""))) return false;
    const conditions = Array.isArray(rule?.conditions) ? rule.conditions : [];
    return !conditions.some((condition) => conditionReferencesField(condition, deletedFieldRefs));
  });
}

/** Keep section fields but detach them when their parent section is deleted. */
export function detachFieldsFromDeletedSection(fields = [], sectionId) {
  return (Array.isArray(fields) ? fields : []).map((field) =>
    String(field?.sectionId ?? "") === String(sectionId)
      ? { ...field, sectionId: null }
      : field,
  );
}
