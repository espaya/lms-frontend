import React from "react";
import Icon from "./Icon";

export default function ConditionalLogicBuilder({
  rules, pages, sourceFields, targets, onAddRule, onUpdateRule,
  onUpdateCondition, onDeleteRule,
}) {
  return (
    <section className="fb-rules-workspace">
      <div className="fb-rules-heading">
        <div><span className="fb-form-kicker">LOGIC BUILDER</span><h3>Conditional logic</h3>
          <p>Build rules to show, hide, enable, disable or navigate based on answers. Rules reference stable field keys.</p></div>
        <button type="button" className="btn btn-primary fb-btn" onClick={onAddRule}>
          <Icon name="add-line" /> Add rule
        </button>
      </div>
      {rules.length === 0 ? (
        <div className="fb-rules-empty"><Icon name="git-branch-line" />
          <strong>No conditional rules yet</strong>
          <span>Add a rule to control a field or page based on a respondent's answer.</span>
        </div>
      ) : (
        <div className="fb-rules-list">
          {rules.map((rule, ruleIndex) => (
            <article className="fb-rule-card" key={rule.id}>
              <div className="fb-rule-card-head">
                <div><strong>{rule.name || `Rule ${ruleIndex + 1}`}</strong><small>When conditions are met…</small></div>
                <div className="fb-rule-head-actions">
                  <label className="fb-rule-enabled"><input type="checkbox" checked={rule.enabled !== false}
                    onChange={(event) => onUpdateRule(rule.id, { enabled: event.target.checked })} /> Enabled</label>
                  <button type="button" className="fb-icon-button" onClick={() => onDeleteRule(rule.id)} aria-label="Delete rule">
                    <Icon name="delete-bin-6-line" />
                  </button>
                </div>
              </div>
              <div className="fb-rule-logic-row"><label>Match</label>
                <select className="form-control" value={rule.logic}
                  onChange={(event) => onUpdateRule(rule.id, { logic: event.target.value })}>
                  <option value="AND">ALL conditions (AND)</option><option value="OR">ANY condition (OR)</option>
                </select>
              </div>
              {(rule.conditions || []).map((condition, conditionIndex) => (
                <div className="fb-rule-condition" key={`${rule.id}-${conditionIndex}`}>
                  <select className="form-control" value={condition.fieldKey}
                    onChange={(event) => onUpdateCondition(rule.id, conditionIndex, { fieldKey: event.target.value })}>
                    {sourceFields.map((field) => <option key={field.id} value={field.key}>{field.label} ({field.key})</option>)}
                  </select>
                  <select className="form-control" value={condition.operator}
                    onChange={(event) => onUpdateCondition(rule.id, conditionIndex, {
                      operator: event.target.value,
                      value: ["is_empty", "is_not_empty"].includes(event.target.value) ? "" : condition.value,
                    })}>
                    <option value="equals">Equals</option><option value="not_equals">Does not equal</option>
                    <option value="contains">Contains</option><option value="not_contains">Does not contain</option>
                    <option value="is_empty">Is empty</option><option value="is_not_empty">Is not empty</option>
                    <option value="greater_than">Greater than</option><option value="greater_or_equal">Greater than or equal</option>
                    <option value="less_than">Less than</option><option value="less_or_equal">Less than or equal</option>
                  </select>
                  {!["is_empty", "is_not_empty"].includes(condition.operator) &&
                    <input className="form-control" value={condition.value ?? ""} placeholder="Compare value"
                      onChange={(event) => onUpdateCondition(rule.id, conditionIndex, { value: event.target.value })} />}
                  <button type="button" className="fb-icon-button" disabled={rule.conditions.length <= 1}
                    onClick={() => onUpdateRule(rule.id, { conditions: rule.conditions.filter((_, i) => i !== conditionIndex) })}>
                    <Icon name="close-line" />
                  </button>
                </div>
              ))}
              <button type="button" className="fb-text-action" onClick={() => onUpdateRule(rule.id, {
                conditions: [...rule.conditions, { fieldKey: sourceFields[0]?.key || "", operator: "equals", value: "" }],
              })}><Icon name="add-line" /> Add condition</button>
              <div className="fb-rule-action"><label>Then</label>
                <select className="form-control" value={rule.action}
                  onChange={(event) => onUpdateRule(rule.id, {
                    action: event.target.value,
                    targetType: event.target.value.includes("page") ? "page" : "field",
                    targetId: event.target.value.includes("page") ? (pages[0]?.id || "") : (targets[0]?.id || ""),
                  })}>
                  <option value="show">Show</option><option value="hide">Hide</option>
                  <option value="enable">Enable</option><option value="disable">Disable</option>
                  <option value="show_page">Show page</option><option value="hide_page">Hide page</option>
                  <option value="navigate_page">Navigate to page</option>
                </select>
                <select className="form-control" value={rule.targetType || "field"}
                  onChange={(event) => onUpdateRule(rule.id, {
                    targetType: event.target.value,
                    targetId: event.target.value === "page" ? pages[0]?.id : targets[0]?.id,
                  })}>
                  <option value="field">Field</option><option value="page">Page</option>
                </select>
                <select className="form-control" value={rule.targetId || ""}
                  onChange={(event) => onUpdateRule(rule.id, { targetId: event.target.value })}>
                  {(rule.targetType === "page" || rule.action?.includes("page") ? pages : targets)
                    .map((target) => <option key={target.id} value={target.id}>
                      {target.title || target.label} {target.key ? `(${target.key})` : ""}
                    </option>)}
                </select>
              </div>
              <div className="fb-rule-summary"><Icon name="sparkling-2-line" />
                <span>{rule.logic === "OR" ? "Any" : "All"} condition(s) match → {rule.action?.replace("_", " ")} target.</span>
              </div>
              <div className="fb-rule-hidden-policy"><label>When a field is hidden</label>
                <select className="form-control" value={rule.hiddenValuePolicy || "exclude"}
                  onChange={(event) => onUpdateRule(rule.id, { hiddenValuePolicy: event.target.value })}>
                  <option value="exclude">Exclude from active submission</option>
                  <option value="retain">Retain but require server-side validation</option>
                </select>
              </div>
            </article>
          ))}
        </div>
      )}
      <div className="fb-editor-note"><Icon name="information-line" />
        <span>Rules are serialized into the schema. Laravel must validate references, unsupported operators, hidden values and navigation loops. Laravel and Flutter must implement identical rule semantics. No arbitrary code is executed.</span>
      </div>
    </section>
  );
}
