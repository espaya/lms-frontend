import React from "react";
import { RULE_OPERATORS, ROW_RULE_ACTIONS, validateRepeatableRowRules } from "../utils/ruleEngine.js";
const setNested=(field,patch)=>({validation:{...(field.validation||{}),...patch}});

const operatorLabels = {
 equals: "Equals", not_equals: "Does not equal", contains: "Contains",
 not_contains: "Does not contain", is_empty: "Is empty", is_not_empty: "Is not empty",
 greater_than: "Greater than", greater_or_equal: "Greater than or equal",
 less_than: "Less than", less_or_equal: "Less than or equal",
};
const makeRowRuleId = () => `row_rule_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const NUMERIC_TYPES = new Set(["number"]);
const DATE_TYPES = new Set(["date", "datetime", "datetime-local", "time"]);
const CHOICE_TYPES = new Set(["select", "radio", "checkboxes", "multiselect", "multi_select"]);
function operatorsForChild(child) {
 const common = ["equals", "not_equals", "is_empty", "is_not_empty"];
 if (NUMERIC_TYPES.has(child?.type) || DATE_TYPES.has(child?.type)) {
  return [...common.slice(0, 2), "greater_than", "greater_or_equal", "less_than", "less_or_equal", ...common.slice(2)];
 }
 if (CHOICE_TYPES.has(child?.type)) return [...common.slice(0, 2), "contains", "not_contains", ...common.slice(2)];
 if (["file", "image", "pdf", "signature", "address"].includes(child?.type)) return common;
 return [...common.slice(0, 2), "contains", "not_contains", ...common.slice(2)];
}
function valueInputType(child) {
 if (child?.type === "number") return "number";
 if (child?.type === "date") return "date";
 if (child?.type === "time") return "time";
 if (["datetime", "datetime-local"].includes(child?.type)) return "datetime-local";
 return "text";
}
function removeNestedChild(field, childKey, childId) {
 const children = (Array.isArray(field.children) ? field.children : []).filter(child => {
  if (childKey != null && childKey !== "") return child.key !== childKey;
  return child.id !== childId;
 });
 const rowRules = (Array.isArray(field.rowRules) ? field.rowRules : []).flatMap(rule => {
  if (rule.targetChildKey === childKey) return [];
  const conditions = (Array.isArray(rule.conditions) ? rule.conditions : []).filter(condition => childKey == null || childKey === "" || condition.childFieldKey !== childKey);
  return conditions.length ? [{ ...rule, conditions }] : [];
 });
 return { children, rowRules };
}

const NESTED_FIELD_TYPES = [
 ["text", "Short text"], ["textarea", "Long text"], ["email", "Email"], ["phone", "Phone"], ["number", "Number"],
 ["select", "Dropdown"], ["radio", "Multiple choice"], ["checkbox", "Checkbox"], ["checkboxes", "Checkbox group"], ["multiselect", "Multi-select"],
 ["date", "Date"], ["time", "Time"], ["datetime", "Date & time"], ["datetime-local", "Date & time (local)"],
 ["file", "File upload"], ["image", "Image upload"], ["pdf", "PDF upload"], ["signature", "Signature"], ["address", "Address"],
];
const CHOICE_FIELD_TYPES = new Set(["select", "radio", "checkboxes", "multiselect"]);
const ADDRESS_PARTS = ["street", "city", "region", "postal_code", "country"];
const childKeyFromLabel = (label) => String(label || "field").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "field";
const parseChildOptions = (text) => text.split("\n").map(line => line.trim()).filter(Boolean).map(line => {
 const split = line.split("|");
 return split.length > 1 ? { label: split[0].trim(), value: split.slice(1).join("|").trim() } : line;
});
const displayChildOptions = (options) => (options || []).map(option => typeof option === "object" ? `${option.label ?? option.value ?? ""}${option.value != null && option.value !== option.label ? `|${option.value}` : ""}` : String(option)).join("\n");
function NestedFieldEditor({ field, onChange }) {
 const children = Array.isArray(field.children) ? field.children : [];
 const patchChild = (index, patch) => onChange({ children: children.map((child, i) => i === index ? { ...child, ...patch } : child) });
 const addChild = () => {
  const base = `item_${Date.now()}`; let key = base; let suffix = 1;
  while (children.some(child => child.key === key)) key = `${base}_${suffix++}`;
  onChange({ children: [...children, { id: `child_${Date.now()}_${children.length}`, key, label: "New item field", type: "text", required: false, placeholder: "Enter your answer" }] });
 };
 return <div className="fb-nested-fields-editor">
  <strong>Nested fields</strong><p>Configure each field that appears inside every repeated item. These controls use the same field types supported by the respondent preview.</p>
  {!children.length && <p className="fb-editor-note">No nested fields yet. Add a field to define the repeated item structure.</p>}
  {children.map((child, index) => <details className="fb-nested-field-card" key={child.id || child.key || index}>
   <summary><span>{child.label || `Nested field ${index + 1}`}</span><small>{NESTED_FIELD_TYPES.find(([type]) => type === child.type)?.[1] || child.type || "Text"}</small></summary>
   <div className="fb-nested-field-settings">
    <label>Field label<input className="form-control" value={child.label || ""} onChange={e => patchChild(index, { label: e.target.value })} placeholder="Field label"/></label>
    <label>Field type<select className="form-control" value={NESTED_FIELD_TYPES.some(([type]) => type === child.type) ? child.type : "text"} onChange={e => {
     const type = e.target.value; const patch = { type };
     if (CHOICE_FIELD_TYPES.has(type) && !Array.isArray(child.options)) patch.options = ["Option 1", "Option 2"];
     if (type === "address" && !Array.isArray(child.addressFields)) patch.addressFields = [...ADDRESS_PARTS];
     if (["file", "image", "pdf"].includes(type)) { patch.maxFileSizeMb = child.maxFileSizeMb || 10; patch.allowedTypes = child.allowedTypes || (type === "image" ? ["image/*"] : type === "pdf" ? [".pdf"] : [".pdf", ".doc", ".docx"]); }
     patchChild(index, patch);
    }}>{NESTED_FIELD_TYPES.map(([type, label]) => <option key={type} value={type}>{label}</option>)}</select></label>
    <label>Placeholder<input className="form-control" value={child.placeholder || ""} onChange={e => patchChild(index, { placeholder: e.target.value })} placeholder="Optional placeholder"/></label>
    <label>Help text<input className="form-control" value={child.helpText || ""} onChange={e => patchChild(index, { helpText: e.target.value })} placeholder="Optional instructions"/></label>
    <label className="fb-nested-required"><input type="checkbox" checked={child.required === true} onChange={e => patchChild(index, { required: e.target.checked })}/> Required in every repeated item</label>
    {child.type === "checkbox" && <label>Checkbox label<input className="form-control" value={child.checkboxLabel || ""} onChange={e => patchChild(index, { checkboxLabel: e.target.value })} placeholder="I agree"/></label>}
    {CHOICE_FIELD_TYPES.has(child.type) && <label>Options (one per line; use Label|value for a custom stored value)<textarea className="form-control" rows={4} value={displayChildOptions(child.options)} onChange={e => patchChild(index, { options: parseChildOptions(e.target.value) })}/></label>}
    {child.type === "textarea" && <label>Rows<input className="form-control" type="number" min="2" max="20" value={child.rows || 3} onChange={e => patchChild(index, { rows: Math.min(20, Math.max(2, Number(e.target.value) || 3)) })}/></label>}
    {child.type === "address" && <fieldset className="fb-nested-address"><legend>Address parts</legend>{ADDRESS_PARTS.map(part => <label key={part}><input type="checkbox" checked={(child.addressFields || ADDRESS_PARTS).includes(part)} onChange={e => { const current = child.addressFields || [...ADDRESS_PARTS]; const next = e.target.checked ? [...current, part] : current.filter(item => item !== part); patchChild(index, { addressFields: next }); }}/> {part.replace(/_/g, " ")}</label>)}</fieldset>}
    {["file", "image", "pdf"].includes(child.type) && <>
     <label>Allowed extensions / MIME types<input className="form-control" value={(child.allowedTypes || []).join(", ")} onChange={e => patchChild(index, { allowedTypes: e.target.value.split(",").map(item => item.trim()).filter(Boolean) })} placeholder=".pdf, .docx, image/*"/></label>
     <div className="fb-validation-grid"><label>Maximum file size (MB)<input className="form-control" type="number" min="1" value={child.maxFileSizeMb || 10} onChange={e => patchChild(index, { maxFileSizeMb: Math.max(1, Number(e.target.value) || 1) })}/></label><label>Maximum files<input className="form-control" type="number" min="1" max="20" value={child.maxFiles || 1} onChange={e => patchChild(index, { maxFiles: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })}/></label></div>
     <label><input type="checkbox" checked={child.multipleFiles === true} onChange={e => patchChild(index, { multipleFiles: e.target.checked })}/> Allow multiple files</label>
    </>}
    {child.type === "number" && <div className="fb-validation-grid"><label>Minimum value<input className="form-control" type="number" value={child.validation?.min ?? ""} onChange={e => patchChild(index, { validation: { ...(child.validation || {}), min: e.target.value === "" ? "" : Number(e.target.value) } })}/></label><label>Maximum value<input className="form-control" type="number" value={child.validation?.max ?? ""} onChange={e => patchChild(index, { validation: { ...(child.validation || {}), max: e.target.value === "" ? "" : Number(e.target.value) } })}/></label></div>}
    <div className="fb-nested-field-actions"><small>Internal key: <code>{child.key || "Missing key"}</code></small><button type="button" className="fb-icon-button" onClick={() => onChange(removeNestedChild(field, child.key, child.id))} aria-label={`Remove nested field ${child.label || index + 1}`}>Remove field</button></div>
   </div>
  </details>)}
  <button type="button" className="fb-text-action" onClick={addChild}>+ Add nested field</button>
 </div>;
}

function RowRulesEditor({ field, onChange }) {
 const children = (Array.isArray(field.children) ? field.children : []).filter(child => typeof child?.key === "string" && child.key.trim());
 const rules = Array.isArray(field.rowRules) ? field.rowRules : [];
 const patchRules = (next) => onChange({ rowRules: next });
 const updateRule = (id, patch) => patchRules(rules.map(rule => rule.id === id ? { ...rule, ...patch } : rule));
 const updateCondition = (rule, index, patch) => updateRule(rule.id, {
  conditions: rule.conditions.map((condition, i) => i === index ? { ...condition, ...patch } : condition),
 });
 const addRule = () => {
  if (!children.length) return;
  patchRules([...rules, {
   id: makeRowRuleId(), enabled: true, logic: "AND",
   conditions: [{ childFieldKey: children[0].key, operator: "equals", value: "" }],
   action: "show", targetChildKey: children[0].key,
  }]);
 };
 const errors = validateRepeatableRowRules({ ...field, rowRules: rules });
 const childName = key => children.find(child => child.key === key)?.label || "Choose child field";
 return <section className="fb-row-rules-editor" aria-label="Repeatable row conditional rules">
  <div className="fb-row-rules-heading">
   <strong>Conditional rules for each row</strong>
   <p>Evaluate each repeated row independently. Conditions and targets can only reference fields inside this group.</p>
  </div>
  {!children.length ? <p className="fb-editor-note">Add nested fields with stable field keys before creating row conditions.</p> : <>
   {rules.length === 0 && <p className="fb-rules-empty">No row conditions configured yet.</p>}
   {rules.map((rule, index) => <article className="fb-rule-card fb-row-rule-card" key={rule.id || index}>
    <header className="fb-rule-card-head">
     <strong>Row rule {index + 1}</strong>
     <label><input type="checkbox" checked={rule.enabled !== false}
      onChange={e => updateRule(rule.id, { enabled: e.target.checked })}/> Enabled</label>
     <button type="button" className="fb-icon-button" aria-label={`Delete row rule ${index + 1}`}
      onClick={() => patchRules(rules.filter(item => item.id !== rule.id))}>×</button>
    </header>
    <label>Match conditions
     <select className="form-control" value={rule.logic || "AND"} onChange={e => updateRule(rule.id, { logic: e.target.value })}>
      <option value="AND">All conditions (AND)</option><option value="OR">Any condition (OR)</option>
     </select>
    </label>
    {(rule.conditions || []).map((condition, conditionIndex) => {
     const sourceChild = children.find(child => child.key === condition.childFieldKey) || children[0];
     const allowedOperators = operatorsForChild(sourceChild);
     const activeOperator = allowedOperators.includes(condition.operator) ? condition.operator : "equals";
     return <div className="fb-rule-condition" key={`${rule.id}-${conditionIndex}`}>
     <label>When field
      <select className="form-control" value={condition.childFieldKey || ""} onChange={e => {
       const nextChild = children.find(child => child.key === e.target.value);
       const nextOperators = operatorsForChild(nextChild);
       updateCondition(rule, conditionIndex, { childFieldKey: e.target.value, operator: nextOperators.includes(condition.operator) ? condition.operator : "equals", value: "" });
      }}>
       {children.map(child => <option key={child.key} value={child.key}>{child.label || child.key}</option>)}
      </select>
     </label>
     <label>Operator
      <select className="form-control" value={activeOperator} onChange={e => updateCondition(rule, conditionIndex, {
       operator: e.target.value, value: ["is_empty", "is_not_empty"].includes(e.target.value) ? "" : condition.value || "",
      })}>
       {allowedOperators.map(operator => <option key={operator} value={operator}>{operatorLabels[operator] || operator}</option>)}
      </select>
     </label>
     {!["is_empty", "is_not_empty"].includes(activeOperator) && <label>Value
      <input className="form-control" type={valueInputType(sourceChild)} value={condition.value ?? ""} onChange={e => updateCondition(rule, conditionIndex, { value: e.target.value })} placeholder="Comparison value"/>
     </label>}
     <button type="button" className="fb-icon-button" disabled={(rule.conditions || []).length <= 1}
      aria-label="Remove condition" onClick={() => updateRule(rule.id, { conditions: rule.conditions.filter((_, i) => i !== conditionIndex) })}>×</button>
    </div>;
    })}
    <button type="button" className="fb-text-action" onClick={() => updateRule(rule.id, {
     conditions: [...(rule.conditions || []), { childFieldKey: children[0].key, operator: "equals", value: "" }],
    })}>+ Add condition</button>
    <label>Then
     <select className="form-control" value={rule.action || "show"} onChange={e => updateRule(rule.id, { action: e.target.value })}>
      {ROW_RULE_ACTIONS.map(action => <option key={action} value={action}>{action[0].toUpperCase() + action.slice(1)}</option>)}
     </select>
    </label>
    <label>Target nested field
     <select className="form-control" value={rule.targetChildKey || ""} onChange={e => updateRule(rule.id, { targetChildKey: e.target.value })}>
      {children.map(child => <option key={child.key} value={child.key}>{child.label || child.key}</option>)}
     </select>
    </label>
    <small>When the rule matches, {rule.action || "show"} “{childName(rule.targetChildKey)}” in that row.</small>
   </article>)}
   <button type="button" className="fb-text-action" onClick={addRule}>+ Add row rule</button>
   {errors.length > 0 && <ul className="fb-row-rule-errors" role="alert">{errors.map((error, i) => <li key={`${error.code}-${i}`}>{error.message}</li>)}</ul>}
  </>}
 </section>;
}

export default function AdvancedFieldSettings({field,onChange,allFields=[]}) {
 const v=field.validation||{};
 const isText=["text","textarea","email","phone"].includes(field.type);
 const isNumeric=field.type==="number";
 const isDate=["date","datetime","datetime-local"].includes(field.type);
 const isTime=field.type==="time";
 const sections=allFields.filter(f=>f.type==="section"&&f.id!==field.id);
 return <div className="fb-editor-section fb-advanced-settings">
  <h4>Advanced validation & structure</h4>
  {isText&&<div className="fb-validation-grid">
   <label>Minimum length<input className="form-control" type="number" min="0" value={v.minLength??""} onChange={e=>onChange(setNested(field,{minLength:e.target.value===""?"":Number(e.target.value)}))}/></label>
   <label>Maximum length<input className="form-control" type="number" min="1" value={v.maxLength??""} onChange={e=>onChange(setNested(field,{maxLength:e.target.value===""?"":Number(e.target.value)}))}/></label>
  </div>}
  {isNumeric&&<div className="fb-validation-grid">
   <label>Minimum value<input className="form-control" type="number" value={v.min??""} onChange={e=>onChange(setNested(field,{min:e.target.value===""?"":Number(e.target.value)}))}/></label>
   <label>Maximum value<input className="form-control" type="number" value={v.max??""} onChange={e=>onChange(setNested(field,{max:e.target.value===""?"":Number(e.target.value)}))}/></label>
  </div>}
  {isDate&&<div className="fb-validation-grid">
   <label>Earliest date<input className="form-control" type="date" value={v.minDate||""} onChange={e=>onChange(setNested(field,{minDate:e.target.value}))}/></label>
   <label>Latest date<input className="form-control" type="date" value={v.maxDate||""} onChange={e=>onChange(setNested(field,{maxDate:e.target.value}))}/></label>
  </div>}
  {isTime&&<div className="fb-validation-grid">
   <label>Earliest time<input className="form-control" type="time" value={v.minTime||""} onChange={e=>onChange(setNested(field,{minTime:e.target.value}))}/></label>
   <label>Latest time<input className="form-control" type="time" value={v.maxTime||""} onChange={e=>onChange(setNested(field,{maxTime:e.target.value}))}/></label>
  </div>}
  {isText&&<label>Validation pattern (regular expression)<input className="form-control" value={v.pattern||""} placeholder="e.g. ^[A-Z]{2}[0-9]{6}$" onChange={e=>onChange(setNested(field,{pattern:e.target.value}))}/></label>}
  <label>Required message<input className="form-control" value={v.requiredMessage||""} placeholder="This field is required." onChange={e=>onChange(setNested(field,{requiredMessage:e.target.value}))}/></label>
  <label>Validation error message<input className="form-control" value={v.patternMessage||""} placeholder="Please enter a valid value." onChange={e=>onChange(setNested(field,{patternMessage:e.target.value}))}/></label>
  {["email","phone","date","datetime","datetime-local","time"].includes(field.type)&&
   <label>Format error message<input className="form-control" value={v.formatMessage||""} placeholder="Enter a valid value." onChange={e=>onChange(setNested(field,{formatMessage:e.target.value}))}/></label>}
  {sections.length>0&&field.type!=="section"&&<label>Place inside section<select className="form-control" value={field.sectionId||""} onChange={e=>onChange({sectionId:e.target.value||null})}><option value="">No section (top level)</option>{sections.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label>}
  {["file","image","pdf"].includes(field.type)&&<>
   <label>Maximum file count<input className="form-control" type="number" min="1" max="20" value={field.maxFiles||1} onChange={e=>onChange({maxFiles:Math.max(1,Number(e.target.value)||1)})}/></label>
   <label>Upload instructions<input className="form-control" value={field.uploadInstructions||""} onChange={e=>onChange({uploadInstructions:e.target.value})}/></label>
   <label><input type="checkbox" checked={field.multipleFiles===true} onChange={e=>onChange({multipleFiles:e.target.checked})}/> Allow multiple files</label>
  </>}
  {field.type==="repeatable"&&<NestedFieldEditor field={field} onChange={onChange}/> }
  {field.type==="repeatable"&&<RowRulesEditor field={field} onChange={onChange}/>}
  <small>These settings are saved in the form schema. The Laravel API must repeat all validation and upload checks as the final authority.</small>
 </div>;
}
