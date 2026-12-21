import React, { useMemo, useState } from "react";
import Icon from "./Icon";
import { evaluateFormRules, validatePage, validateFieldValue } from "../utils/ruleEngine";

export default function FormPreviewModal({ open, onClose, form, onSubmit }) {
  const [answers, setAnswers] = useState({});
  const [pageIndex, setPageIndex] = useState(0);
  const [mobile, setMobile] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  if (!open) return null;

  const ruleState = evaluateFormRules(form, answers);
  const visiblePages = form.pages.filter(p => ruleState.pages[p.id] !== false);
  const page = visiblePages[Math.min(pageIndex, visiblePages.length - 1)] || visiblePages[0];
  const update = (key, value) => { setAnswers(a => ({ ...a, [key]: value })); setErrors({}); setSubmitError(""); };
  const validateCurrentPage = () => {
    const e = page ? validatePage(page, answers, ruleState) : {};
    setErrors(e);
    return e;
  };
  const goNext = () => {
    if (Object.keys(validateCurrentPage()).length) return;
    if (ruleState.navigation) {
      const targetIndex = visiblePages.findIndex(p => p.id === ruleState.navigation);
      if (targetIndex >= 0) { setPageIndex(targetIndex); return; }
    }
    setPageIndex(i => Math.min(i + 1, visiblePages.length - 1));
  };
  const submit = async () => {
    const allErrors = {};
    visiblePages.forEach(p => Object.assign(allErrors, validatePage(p, answers, ruleState)));
    setErrors(allErrors);
    if (Object.keys(allErrors).length) {
      setSubmitError("Please correct the highlighted answers before submitting.");
      const firstInvalidPage = visiblePages.findIndex(p => p.fields.some(f => allErrors[f.key]));
      if (firstInvalidPage >= 0) setPageIndex(firstInvalidPage);
      return;
    }
    const activeAnswers = {};
    visiblePages.forEach(p => p.fields.forEach(f => {
      const state = ruleState.fields[f.id] || { visible: true, enabled: true };
      if (state.visible && state.enabled && !["heading","paragraph","divider","section"].includes(f.type)
          && Object.prototype.hasOwnProperty.call(answers, f.key)) activeAnswers[f.key] = answers[f.key];
    }));
    setSaving(true);
    try {
      await onSubmit?.(activeAnswers);
      setSubmitError("");
      window.alert(form.completionMessage || "Preview submission saved locally.");
      onClose();
    } catch (e) {
      setSubmitError(e?.message || "Unable to save this preview submission.");
    } finally { setSaving(false); }
  };

  const renderField = (field) => {
    const status = ruleState.fields[field.id] || { visible: true, enabled: true };
    if (field.type === "section") {
      if (!status.visible) return null;
      return <section className="fb-runtime-section" key={field.id}>
        <h4>{field.label}</h4>{field.helpText}
        <div className="fb-runtime-section-fields">{page.fields.filter(child => child.sectionId === field.id).map(renderField)}</div>
      </section>;
    }
    if (!status.visible) return null;
    if (["heading","paragraph","divider"].includes(field.type)) {
      if (field.type === "heading") return <h4 key={field.id}>{field.label}</h4>;
      if (field.type === "paragraph") return <p key={field.id}>{field.label}</p>;
      return <hr key={field.id}/>;
    }
    const common = {
      className: "form-control", disabled: !status.enabled,
      value: answers[field.key] ?? (field.type === "checkbox" ? false : ""),
      onChange: e => update(field.key, field.type === "checkbox" ? e.target.checked : e.target.value),
      placeholder: field.placeholder || "",
    };
    let input;
    if (field.type === "textarea") input = <textarea {...common}/>;
    else if (["select","radio","checkboxes","multiselect"].includes(field.type)) {
      input = field.type === "radio" || field.type === "checkboxes"
        ? <div className="fb-choice-list">{(field.options || []).map(o => <label key={o}>
          <input type={field.type === "radio" ? "radio" : "checkbox"} name={field.key}
            checked={field.type === "radio" ? answers[field.key] === o : (answers[field.key] || []).includes(o)}
            onChange={e => update(field.key, field.type === "radio" ? o : e.target.checked ? [...(answers[field.key] || []), o] : (answers[field.key] || []).filter(x => x !== o))}
            disabled={!status.enabled}/> {o}</label>)}</div>
        : <select {...common} multiple={field.type === "multiselect"}
          onChange={e => update(field.key, field.type === "multiselect" ? Array.from(e.target.selectedOptions).map(o => o.value) : e.target.value)}>
          {field.type !== "multiselect" && <option value="">Select an option</option>}
          {(field.options || []).map(o => <option key={o} value={o}>{o}</option>)}
        </select>;
    } else if (["date","time","datetime"].includes(field.type)) {
      input = <input {...common} type={field.type === "datetime" ? "datetime-local" : field.type}
        min={field.validation?.minDate || undefined} max={field.validation?.maxDate || undefined}/>;
    } else if (["file","image","pdf"].includes(field.type)) {
      input = <input className="form-control" type="file"
        accept={(field.allowedTypes || []).join(",")}
        multiple={field.multipleFiles === true}
        disabled={!status.enabled}
        onChange={e => {
          const selected = Array.from(e.target.files || []);
          const maxFiles = field.multipleFiles ? Number(field.maxFiles || 1) : 1;
          const maxBytes = Number(field.maxFileSizeMb || 10) * 1024 * 1024;
          const allowed = (field.allowedTypes || []).map(x => x.toLowerCase());
          const invalid = selected.find(file => file.size > maxBytes || (allowed.length && !allowed.some(ext => file.name.toLowerCase().endsWith(ext))));
          if (selected.length > maxFiles) { setErrors(old => ({ ...old, [field.key]: [`Select no more than ${maxFiles} file(s).`] })); return; }
          if (invalid) { setErrors(old => ({ ...old, [field.key]: [`${invalid.name} is not an allowed file or exceeds the size limit.`] })); return; }
          update(field.key, selected.map(file => ({ name: file.name, size: file.size, type: file.type, lastModified: file.lastModified })));
        }}/>;
    } else if (field.type === "address") {
      const parts = field.addressFields || ["street","city","region","postal_code","country"];
      const value = answers[field.key] || {};
      input = <div className="fb-address-preview">{parts.map(k => <input key={k} className="form-control"
        placeholder={k.replace("_"," ")} disabled={!status.enabled} value={value[k] || ""}
        onChange={e => update(field.key, { ...value, [k]: e.target.value })}/>)}</div>;
    } else if (field.type === "repeatable") {
      input = <RepeatableInput field={field} value={answers[field.key] || []} onChange={v => update(field.key, v)}/>;
    } else if (field.type === "signature") {
      input = <div className="fb-signature-input"><input className="form-control" placeholder="Type full name as signature" value={answers[field.key] || ""} onChange={e => update(field.key,e.target.value)} disabled={!status.enabled}/><small>Typed signature preview only; connect a signature capture component before production.</small></div>;
    } else if (field.type === "checkbox") {
      input = <label><input type="checkbox" checked={!!answers[field.key]} onChange={e => update(field.key,e.target.checked)} disabled={!status.enabled}/> {field.label}</label>;
    } else input = <input {...common} type={field.type === "email" ? "email" : field.type === "number" ? "number" : field.type === "phone" ? "tel" : "text"}/>;

    const fieldError = errors[field.key] || [];
    return <div className="fb-runtime-field" key={field.id} style={{ gridColumn: `span ${Math.min(12,Math.max(1,Number(field.columnSpan)||12))}` }}>
      <label>{field.label}{field.required ? " *" : ""}</label>{input}
      {field.helpText && <small>{field.helpText}</small>}
      {fieldError.map(e => <small className="fb-runtime-error" key={e}>{e}</small>)}
    </div>;
  };

  return <div className="fb-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className={`fb-preview-modal fb-live-preview ${mobile ? "is-mobile" : ""}`} role="dialog" aria-modal="true" aria-label="Interactive form preview">
      <div className="fb-modal-header"><div><strong>Interactive form preview</strong><small>Try answers, validate pages and submit a local test response.</small></div>
        <div className="fb-preview-tools">
          <button type="button" className={mobile ? "active" : ""} onClick={() => setMobile(v => !v)}><Icon name="smartphone-line"/> {mobile ? "Mobile" : "Desktop"}</button>
          <button type="button" onClick={() => { setAnswers({}); setErrors({}); setPageIndex(0); setSubmitError(""); }}>Reset</button>
          <button type="button" onClick={onClose} aria-label="Close preview"><Icon name="close-line"/></button>
        </div>
      </div>
      <div className="fb-preview-content"><div className="fb-preview-form">
        <span className="fb-form-kicker">{(form.category || "General").toUpperCase()}</span><h2>{form.title}</h2><p>{form.description}</p>
        {form.settings?.showProgress !== false && <div className="fb-preview-progress"><span style={{ width: `${((pageIndex+1)/Math.max(visiblePages.length,1))*100}%` }}/></div>}
        {page && <><h5>{page.title}</h5>{page.description && <p>{page.description}</p>}
          <div className="fb-runtime-grid">{page.fields.filter(field => !field.sectionId).map(renderField)}</div></>}
        {Object.keys(errors).length > 0 && <p className="fb-runtime-error">Please review the highlighted fields.</p>}
        {submitError && <p className="fb-runtime-error">{submitError}</p>}
        <div className="fb-preview-nav">
          <button type="button" className="btn btn-light" disabled={pageIndex === 0} onClick={() => setPageIndex(i => Math.max(0,i-1))}>Previous</button>
          {pageIndex < visiblePages.length-1
            ? <button type="button" className="btn btn-primary" onClick={goNext}>Next</button>
            : <button type="button" className="btn btn-primary" disabled={saving} onClick={submit}>{saving ? "Saving…" : "Submit preview response"}</button>}
        </div>
        <details className="fb-preview-debug"><summary>Preview state (for rule testing)</summary><pre>{JSON.stringify({ answers, ruleState },null,2)}</pre></details>
      </div></div>
    </div>
  </div>;
}

function RepeatableInput({ field, value, onChange }) {
  const children = field.children?.length ? field.children : [{ key: "value", label: field.itemLabel || "Item", type: "text" }];
  const min = Number(field.minItems ?? 0), max = Number(field.maxItems || 5);
  return <div className="fb-repeatable-live">
    {value.map((row,i) => <div className="fb-repeatable-row" key={i}>
      {children.map(child => <label key={child.key}>{child.label}<input className="form-control"
        type={child.type === "number" ? "number" : child.type === "date" ? "date" : child.type === "email" ? "email" : "text"}
        value={row[child.key] || ""} onChange={e => onChange(value.map((v,j) => j === i ? { ...v, [child.key]: e.target.value } : v))}/></label>)}
      <button type="button" disabled={value.length <= min} onClick={() => onChange(value.filter((_,j) => j !== i))}>Remove item</button>
    </div>)}
    <button type="button" disabled={value.length >= max} onClick={() => onChange([...value,Object.fromEntries(children.map(c => [c.key,""]))])}>+ Add item</button>
  </div>;
}
