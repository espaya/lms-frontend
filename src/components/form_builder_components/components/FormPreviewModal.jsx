import React, { useEffect, useMemo, useRef, useState } from "react";
import Icon from "./Icon";
import SignatureCapture from "./SignatureCapture";
import AnswerPreview from "./AnswerPreview";
import useModalFocus from "../utils/useModalFocus";
import {
  evaluateFormRules,
  validatePage,
  collectActiveAnswers,
  resolveNextPageIndex,
  resolveVisiblePageIndex,
  getEffectiveFieldState,
  getRepeatableRowFieldState,
  validateFieldValue,
} from "../utils/ruleEngine";

const getOption = (option) => option && typeof option === "object"
  ? { label: String(option.label ?? option.value ?? ""), value: String(option.value ?? option.label ?? "") }
  : { label: String(option ?? ""), value: String(option ?? "") };

function focusFirstInvalid(container, nestedSelector, errorSelector) {
  if (!container) return;
  const nested = container.querySelector(nestedSelector);
  const error = nested || container.querySelector(errorSelector);
  const target = nested || error?.closest(".fb-runtime-field") || error?.parentElement;
  if (!target) return;
  target.scrollIntoView?.({ behavior: "smooth", block: "center" });
  const control = target.matches?.("input,select,textarea,button,[tabindex]")
    ? target
    : target.querySelector?.("input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),[tabindex]:not([tabindex='-1'])");
  control?.focus?.({ preventScroll: true });
}

export default function FormPreviewModal({ open, onClose, form, onSubmit }) {
  const [answers, setAnswers] = useState({});
  const [pageIndex, setPageIndex] = useState(0);
  const [mobile, setMobile] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reviewStep, setReviewStep] = useState(false);
  const previewContentRef = useRef(null);
  const dialogRef = useRef(null);
  const pendingInvalidFocusRef = useRef(false);
  useModalFocus(open, dialogRef, onClose);

  useEffect(() => {
    if (!open) return;
    setAnswers({});
    setPageIndex(0);
    setErrors({});
    setSubmitError("");
    setReviewStep(false);
    setSaving(false);
  }, [open, form?.id, form?.updatedAt, form?.title]);

  const ruleState = useMemo(() => evaluateFormRules(form || {}, answers), [form, answers]);
  const visiblePages = useMemo(() => (form?.pages || []).filter(p => ruleState.pages[p.id] !== false), [form, ruleState]);
  const previousVisiblePages = useRef(visiblePages);
  useEffect(() => {
    if (previousVisiblePages.current !== visiblePages) {
      const nextIndex = resolveVisiblePageIndex(previousVisiblePages.current, visiblePages, pageIndex);
      if (nextIndex >= 0 && nextIndex !== pageIndex) setPageIndex(nextIndex);
      if (nextIndex < 0) setPageIndex(0);
      previousVisiblePages.current = visiblePages;
    }
  }, [visiblePages, pageIndex]);

  useEffect(() => {
    const activeKeys = new Set();
    visiblePages.forEach((visiblePage) => {
      (visiblePage.fields || []).forEach((field) => {
        const status = getEffectiveFieldState(field, visiblePage.fields || [], ruleState);
        if (status.visible && status.enabled) activeKeys.add(field.key || field.id);
      });
    });
    setErrors((current) => {
      const next = Object.fromEntries(Object.entries(current).filter(([key]) => activeKeys.has(key)));
      return Object.keys(next).length === Object.keys(current).length ? current : next;
    });
  }, [visiblePages, ruleState]);

  useEffect(() => {
    if (!pendingInvalidFocusRef.current) return;
    pendingInvalidFocusRef.current = false;
    const frame = requestAnimationFrame(() => focusFirstInvalid(
      previewContentRef.current,
      ".fb-repeatable-child.has-error",
      ".fb-runtime-error"
    ));
    return () => cancelAnimationFrame(frame);
  }, [errors, pageIndex]);

  const safePageIndex = Math.min(pageIndex, Math.max(visiblePages.length - 1, 0));
  const page = visiblePages[safePageIndex];
  const activeAnswers = collectActiveAnswers(form || {}, answers, ruleState);
  const reviewEntries = (form?.pages || []).flatMap(p =>
    (p.fields || []).filter(f => Object.prototype.hasOwnProperty.call(activeAnswers, f.key || f.id))
      .map(f => ({ key: f.key || f.id, label: f.label || f.key || f.id, field: f, value: activeAnswers[f.key || f.id] }))
  );
  if (!open) return null;
  const update = (key, value) => {
    setAnswers((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    setSubmitError("");
  };
  const validateCurrentPage = () => {
    const e = page ? validatePage(page, answers, ruleState) : {};
    setErrors(e);
    if (Object.keys(e).length) pendingInvalidFocusRef.current = true;
    return e;
  };
  const goNext = () => {
    if (Object.keys(validateCurrentPage()).length) return;
    const nextIndex = resolveNextPageIndex(visiblePages, safePageIndex, ruleState.navigation);
    if (nextIndex >= 0) setPageIndex(nextIndex);
  };
  const submit = async () => {
    const allErrors = {};
    visiblePages.forEach(p => Object.assign(allErrors, validatePage(p, answers, ruleState)));
    setErrors(allErrors);
    if (Object.keys(allErrors).length) {
      pendingInvalidFocusRef.current = true;
      setSubmitError("Please correct the highlighted answers before submitting.");
      const firstInvalidPage = visiblePages.findIndex(p =>
        (p.fields || []).some(f => allErrors[f.key || f.id])
      );
      if (firstInvalidPage >= 0) setPageIndex(firstInvalidPage);
      return;
    }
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

  const renderField = (field, inheritedStatus = { visible: true, enabled: true }) => {
    const ownStatus = ruleState.fields[field.id] || { visible: true, enabled: true };
    const status = {
      visible: inheritedStatus.visible && ownStatus.visible,
      enabled: inheritedStatus.enabled && ownStatus.enabled,
    };
    if (field.type === "section") {
      if (!status.visible) return null;
      return <section className="fb-runtime-section" key={field.id}>
        <h4>{field.label}</h4>{field.helpText}
        <div className="fb-runtime-section-fields">{page.fields.filter(child => child.sectionId === field.id).map(child => renderField(child, status))}</div>
      </section>;
    }
    if (!status.visible) return null;
    // Page-break markers are structural metadata; page navigation is driven by form.pages.
    // They must never appear as respondent-facing text inputs.
    if (field.type === "pagebreak") return null;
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
    else if (["select","radio","checkboxes","multiselect","multi_select"].includes(field.type)) {
      input = field.type === "radio" || field.type === "checkboxes"
        ? <div className="fb-choice-list">{(field.options || []).map(rawOption => {
          const option = getOption(rawOption);
          return <label key={option.value}>
            <input type={field.type === "radio" ? "radio" : "checkbox"} name={field.key}
              checked={field.type === "radio" ? answers[field.key] === option.value : (answers[field.key] || []).includes(option.value)}
              onChange={e => update(field.key, field.type === "radio" ? option.value : e.target.checked ? [...(answers[field.key] || []), option.value] : (answers[field.key] || []).filter(x => x !== option.value))}
              disabled={!status.enabled}/> {option.label}</label>;
        })}</div>
        : <select {...common} multiple={["multiselect","multi_select"].includes(field.type)}
          onChange={e => update(field.key, ["multiselect","multi_select"].includes(field.type) ? Array.from(e.target.selectedOptions).map(o => o.value) : e.target.value)}>
          {!["multiselect","multi_select"].includes(field.type) && <option value="">Select an option</option>}
          {(field.options || []).map(rawOption => {
            const option = getOption(rawOption);
            return <option key={option.value} value={option.value}>{option.label}</option>;
          })}
        </select>;
    } else if (["date","time","datetime"].includes(field.type)) {
      input = <input {...common} type={field.type === "datetime" ? "datetime-local" : field.type}
        min={field.validation?.minDate || undefined} max={field.validation?.maxDate || undefined}/>;
    } else if (["file","image","pdf"].includes(field.type)) {
      const selectedFiles = Array.isArray(answers[field.key])
        ? answers[field.key]
        : answers[field.key] ? [answers[field.key]] : [];
      const multiple = field.multipleFiles === true;
      const maxFiles = multiple ? Math.max(1, Number(field.maxFiles || 1)) : 1;
      const maxBytes = Math.max(1, Number(field.maxFileSizeMb || 10)) * 1024 * 1024;
      const configuredTypes = Array.isArray(field.allowedTypes) ? field.allowedTypes : [];
      const allowedTypes = configuredTypes.length ? configuredTypes
        : field.type === "image" ? ["image/*"]
        : field.type === "pdf" ? [".pdf", "application/pdf"] : [];
      input = <div className="fb-upload-live">
        <input className="form-control" type="file"
          accept={allowedTypes.join(",") || undefined}
          multiple={multiple}
          disabled={!status.enabled}
          onChange={e => {
            const selected = Array.from(e.target.files || []);
            const allowed = allowedTypes.map(x => String(x).toLowerCase().trim());
            const isAllowed = file => !allowed.length || allowed.some(rule => rule.startsWith(".")
              ? file.name.toLowerCase().endsWith(rule)
              : rule.endsWith("/*") ? file.type.toLowerCase().startsWith(rule.slice(0, -1))
              : file.type.toLowerCase() === rule);
            const existing = field.multipleFiles === true
              ? (Array.isArray(answers[field.key]) ? answers[field.key] : [])
              : [];
            if (existing.length + selected.length > maxFiles) {
              setErrors(old => ({ ...old, [field.key]: [`You already selected ${existing.length} file(s). Select no more than ${maxFiles} file(s) in total.`] }));
              e.target.value = "";
              return;
            }
            const invalid = selected.find(file => file.size > maxBytes || !isAllowed(file));
            if (invalid) {
              setErrors(old => ({ ...old, [field.key]: [`${invalid.name} is not an allowed file or exceeds the ${field.maxFileSizeMb || 10} MB limit.`] }));
              e.target.value = "";
              return;
            }
            setErrors(old => { const next = { ...old }; delete next[field.key]; return next; });
            update(field.key, (multiple ? [...existing, ...selected] : selected).map(file => ({ name: file.name, size: file.size, type: file.type, lastModified: file.lastModified })));
            e.target.value = "";
          }}/>
        {selectedFiles.length > 0 && <ul className="fb-upload-file-list">{selectedFiles.map((file, index) =>
          <li key={`${file.name}-${file.lastModified || 0}-${index}`}><span>{file.name} <small>({(file.size / (1024 * 1024)).toFixed(2)} MB)</small></span>
            <button type="button" disabled={!status.enabled} onClick={() => { update(field.key, selectedFiles.filter((_, i) => i !== index)); setErrors(old => { const next = { ...old }; delete next[field.key]; return next; }); }}>Remove</button>
          </li>)}</ul>}
        {field.uploadInstructions && <small>{field.uploadInstructions}</small>}
      </div>;
    } else if (field.type === "address") {
      const parts = field.addressFields || ["street","city","region","postal_code","country"];
      const value = answers[field.key] || {};
      input = <div className="fb-address-preview">{parts.map(k => <input key={k} className="form-control"
        placeholder={k.replace("_"," ")} disabled={!status.enabled} value={value[k] || ""}
        onChange={e => update(field.key, { ...value, [k]: e.target.value })}/>)}</div>;
    } else if (field.type === "repeatable") {
      input = <RepeatableInput field={field} value={answers[field.key] || []} onChange={v => update(field.key, v)} disabled={!status.enabled} showErrors={Boolean(errors[field.key])}/>;
    } else if (field.type === "signature") {
      input = <SignatureCapture value={answers[field.key] || ""} onChange={value => update(field.key, value)} disabled={!status.enabled}/>;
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
    <div ref={dialogRef} tabIndex={-1} className={`fb-preview-modal fb-live-preview ${mobile ? "is-mobile" : ""}`} role="dialog" aria-modal="true" aria-label="Interactive form preview">
      <div className="fb-modal-header"><div><strong>Interactive form preview</strong><small>Try answers, validate pages and submit a local test response.</small></div>
        <div className="fb-preview-tools">
          <button type="button" className={mobile ? "active" : ""} onClick={() => setMobile(v => !v)}><Icon name="smartphone-line"/> {mobile ? "Mobile" : "Desktop"}</button>
          <button type="button" onClick={() => { setAnswers({}); setErrors({}); setPageIndex(0); setSubmitError(""); setReviewStep(false); }}>Reset</button>
          <button type="button" onClick={onClose} aria-label="Close preview"><Icon name="close-line"/></button>
        </div>
      </div>
      <div className="fb-preview-content" ref={previewContentRef}><div className="fb-preview-form">
        <span className="fb-form-kicker">{(form.category || "General").toUpperCase()}</span><h2>{form.title}</h2><p>{form.description}</p>
        {form.settings?.showProgress !== false && visiblePages.length > 0 && <div className="fb-preview-progress"><span style={{ width: `${((safePageIndex+1)/visiblePages.length)*100}%` }}/></div>}
        {!reviewStep && visiblePages.length === 0 && (
          <div className="fb-runtime-empty" role="status">
            <strong>No form fields are available to preview.</strong>
            <p>Check that the form schema contains at least one page with fields and that conditional page rules are not hiding every page.</p>
          </div>
        )}
        {reviewStep ? <section className="fb-preview-review">
          <h5>Review your answers</h5>
          <p>Check your active answers before completing this preview.</p>
          {reviewEntries.length ? reviewEntries.map(entry => <div className="fb-review-item" key={entry.key}>
            <strong>{entry.label}</strong>
            <div className="fb-review-answer"><AnswerPreview field={entry.field} value={entry.value} /></div>
          </div>) : <p>No active answers have been entered.</p>}
        </section> : page && <><h5>{page.title}</h5>{page.description && <p>{page.description}</p>}
          <div className="fb-runtime-grid">{page.fields.filter(field => !field.sectionId).map((field) => renderField(field))}</div></>}
        {Object.keys(errors).length > 0 && <p className="fb-runtime-error">Please review the highlighted fields.</p>}
        {submitError && <p className="fb-runtime-error">{submitError}</p>}
        <div className="fb-preview-nav">
          <button type="button" className="btn btn-light" disabled={!reviewStep && safePageIndex === 0} onClick={() => reviewStep ? setReviewStep(false) : setPageIndex(Math.max(0,safePageIndex-1))}>{reviewStep ? "Back to form" : "Previous"}</button>
          {reviewStep
            ? <button type="button" className="btn btn-primary" disabled={saving} onClick={submit}>{saving ? "Saving…" : "Confirm preview response"}</button>
            : safePageIndex < visiblePages.length-1
              ? <button type="button" className="btn btn-primary" onClick={goNext}>Next</button>
              : <button type="button" className="btn btn-primary" disabled={!page} onClick={() => { if (!Object.keys(validateCurrentPage()).length) setReviewStep(true); }}>Review answers</button>}
        </div>
        <details className="fb-preview-debug"><summary>Preview state (for rule testing)</summary><pre>{JSON.stringify({ answers, ruleState },null,2)}</pre></details>
      </div></div>
    </div>
  </div>;
}

function RepeatableInput({ field, value, onChange, disabled = false, showErrors = false }) {
  const children = Array.isArray(field.children) ? field.children : [];
  const rows = Array.isArray(value) ? value : [];
  const min = Math.max(0, Number(field.minItems ?? 0));
  const max = Math.max(min, Number(field.maxItems ?? 5));
  const keyOf = (child, index) => child.key || child.id || `child_${index + 1}`;
  const updateRow = (i, key, next) => onChange(rows.map((row, index) => index === i ? { ...row, [key]: next } : row));
  const renderChild = (child, row, i, childIndex, status) => {
    const key = keyOf(child, childIndex);
    const value = row?.[key] ?? (child.type === "checkbox" ? false : ["checkboxes","multiselect","multi_select"].includes(child.type) ? [] : "");
    const locked = disabled || !status.enabled;
    const options = (child.options || []).map(getOption);
    let control;
    if (child.type === "textarea") control = <textarea className="form-control" rows={child.rows || 3} disabled={locked} required={!!child.required} minLength={child.validation?.minLength ?? undefined} maxLength={child.validation?.maxLength ?? undefined} value={value} placeholder={child.placeholder || ""} onChange={e => updateRow(i,key,e.target.value)}/>;
    else if (["select","radio","checkboxes","multiselect","multi_select"].includes(child.type)) {
      const multi = ["checkboxes","multiselect","multi_select"].includes(child.type);
      if (child.type === "radio" || child.type === "checkboxes") control = <div className="fb-choice-list">{options.map(option => <label key={option.value}><input type={child.type === "radio" ? "radio" : "checkbox"} name={`${field.key}-${i}-${key}`} disabled={locked} checked={child.type === "radio" ? value === option.value : (Array.isArray(value) ? value : []).includes(option.value)} onChange={e => updateRow(i,key,child.type === "radio" ? option.value : e.target.checked ? [...(Array.isArray(value) ? value : []),option.value] : (Array.isArray(value) ? value : []).filter(v => v !== option.value))}/> {option.label}</label>)}</div>;
      else control = <select className="form-control" disabled={locked} multiple={multi} value={multi ? (Array.isArray(value) ? value : []) : value} onChange={e => updateRow(i,key,multi ? Array.from(e.target.selectedOptions,o=>o.value) : e.target.value)}>{!multi && <option value="">Select an option</option>}{options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>;
    } else if (child.type === "checkbox") control = <label><input type="checkbox" disabled={locked} checked={value === true} onChange={e=>updateRow(i,key,e.target.checked)}/> {child.checkboxLabel || child.label}</label>;
    else if (["date","time","datetime","datetime-local"].includes(child.type)) control = <input className="form-control" type={child.type === "datetime" ? "datetime-local" : child.type} disabled={locked} required={!!child.required} value={value} min={child.type === "time" ? child.validation?.minTime : child.validation?.minDate} max={child.type === "time" ? child.validation?.maxTime : child.validation?.maxDate} onChange={e=>updateRow(i,key,e.target.value)}/>;
    else if (child.type === "signature") control = <SignatureCapture value={value} onChange={v=>updateRow(i,key,v)} disabled={locked}/>;
    else if (child.type === "address") { const parts = child.addressFields?.length ? child.addressFields : ["street","city","region","postal_code","country"]; control = <div className="fb-address-preview">{parts.map(part=><input key={part} className="form-control" placeholder={part.replace(/_/g," ")} disabled={locked} value={value?.[part] || ""} onChange={e=>updateRow(i,key,{...(value || {}),[part]:e.target.value})}/>)}</div>; }
    else if (["file","image","pdf"].includes(child.type)) { const files=Array.isArray(value)?value:value?[value]:[]; const multiple=child.multipleFiles===true; const allowed=child.allowedTypes?.length?child.allowedTypes:child.type==="image"?["image/*"]:child.type==="pdf"?[".pdf","application/pdf"]:[]; control=<div><input className="form-control" type="file" disabled={locked} multiple={multiple} accept={allowed.join(",")||undefined} onChange={e=>{const selected=Array.from(e.target.files||[]);const maxCount=multiple?Math.max(1,Number(child.maxFiles||1)):1;const maxBytes=Number(child.maxFileSizeMb||10)*1048576;const valid=f=>!allowed.length||allowed.some(rule=>rule.startsWith(".")?f.name.toLowerCase().endsWith(rule.toLowerCase()):rule.endsWith("/*")?f.type.toLowerCase().startsWith(rule.slice(0,-1).toLowerCase()):f.type.toLowerCase()===rule.toLowerCase());if((multiple?files.length:0)+selected.length<=maxCount&&selected.every(f=>f.size<=maxBytes&&valid(f)))updateRow(i,key,multiple?[...files,...selected].map(f=>({name:f.name,size:f.size,type:f.type,lastModified:f.lastModified})):selected[0]?{name:selected[0].name,size:selected[0].size,type:selected[0].type,lastModified:selected[0].lastModified}:null);e.target.value="";}}/>{files.map((f,n)=><div key={`${f.name}-${n}`}>{f.name}<button type="button" disabled={locked} onClick={()=>updateRow(i,key,multiple?files.filter((_,j)=>j!==n):null)}>Remove</button></div>)}</div>; }
    else control = <input className="form-control" type={child.type==="email"?"email":child.type==="number"?"number":child.type==="phone"?"tel":"text"} disabled={locked} required={!!child.required} value={value} placeholder={child.placeholder||""} min={child.validation?.min} max={child.validation?.max} minLength={child.validation?.minLength ?? undefined} maxLength={child.validation?.maxLength ?? undefined} pattern={child.validation?.pattern || undefined} onChange={e=>updateRow(i,key,e.target.value)}/>;
    const childErrors = showErrors && status.visible && status.enabled ? validateFieldValue(child, value) : [];
    const childDomId = `fb-repeatable-${field.key || field.id}-${i}-${key}`;
    const labelId = `${childDomId}-label`;
    const errorId = `${childDomId}-errors`;
    return <div className={`fb-repeatable-child${childErrors.length ? " has-error" : ""}`} key={key} role="group" aria-labelledby={labelId} aria-describedby={childErrors.length ? errorId : undefined} tabIndex={-1}>
      <span className="fb-repeatable-child-label" id={labelId}>{child.label || "Untitled field"}{child.required ? " *" : ""}</span>
      {control}
      {child.helpText && <small>{child.helpText}</small>}
      <div className="fb-repeatable-child-errors" id={errorId} aria-live="polite" aria-atomic="true">
        {childErrors.map((message, errorIndex) => <small className="fb-runtime-error fb-repeatable-child-error" key={`${key}-error-${errorIndex}`}>{message}</small>)}
      </div>
    </div>;
  };
  return <div className="fb-repeatable-live">{rows.map((row,i)=>{const state=getRepeatableRowFieldState(field,row||{});return <div className="fb-repeatable-row" key={`${field.key||field.id}-${i}`} role="group" aria-label={`Repeatable item ${i+1}`}><strong>Item {i+1}</strong>{children.map((child,index)=>{const key=keyOf(child,index);const status=state[key]||{visible:true,enabled:true};return status.visible?renderChild(child,row,i,index,status):null;})}<button type="button" disabled={disabled||rows.length<=min} onClick={()=>onChange(rows.filter((_,j)=>j!==i))} aria-label={`Remove item ${i+1}`}>Remove item</button></div>;})}<button type="button" disabled={disabled||rows.length>=max} onClick={()=>onChange([...rows,Object.fromEntries(children.map((child,index)=>[keyOf(child,index),child.type==="checkbox"?false:["checkboxes","multiselect","multi_select"].includes(child.type)?[]:""]))])} aria-label="Add repeatable item">+ Add item</button></div>;
}
