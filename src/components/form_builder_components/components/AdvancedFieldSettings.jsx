import React from "react";
const setNested=(field,patch)=>({validation:{...(field.validation||{}),...patch}});
export default function AdvancedFieldSettings({field,onChange,allFields=[]}) {
 const v=field.validation||{};
 const isText=["text","textarea","email","phone"].includes(field.type);
 const isNumeric=field.type==="number";
 const isDate=field.type==="date"||field.type==="datetime";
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
  {isText&&<label>Validation pattern (regular expression)<input className="form-control" value={v.pattern||""} placeholder="e.g. ^[A-Z]{2}[0-9]{6}$" onChange={e=>onChange(setNested(field,{pattern:e.target.value}))}/></label>}
  <label>Required message<input className="form-control" value={v.requiredMessage||""} placeholder="This field is required." onChange={e=>onChange(setNested(field,{requiredMessage:e.target.value}))}/></label>
  <label>Validation error message<input className="form-control" value={v.patternMessage||""} placeholder="Please enter a valid value." onChange={e=>onChange(setNested(field,{patternMessage:e.target.value}))}/></label>
  {sections.length>0&&field.type!=="section"&&<label>Place inside section<select className="form-control" value={field.sectionId||""} onChange={e=>onChange({sectionId:e.target.value||null})}><option value="">No section (top level)</option>{sections.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label>}
  {["file","image","pdf"].includes(field.type)&&<>
   <label>Maximum file count<input className="form-control" type="number" min="1" max="20" value={field.maxFiles||1} onChange={e=>onChange({maxFiles:Math.max(1,Number(e.target.value)||1)})}/></label>
   <label>Upload instructions<input className="form-control" value={field.uploadInstructions||""} onChange={e=>onChange({uploadInstructions:e.target.value})}/></label>
   <label><input type="checkbox" checked={field.multipleFiles===true} onChange={e=>onChange({multipleFiles:e.target.checked})}/> Allow multiple files</label>
  </>}
  {field.type==="repeatable"&&<div className="fb-nested-fields-editor">
   <strong>Nested fields</strong><p>Define the fields repeated for each item.</p>
   {(field.children||[]).map((child,i)=><div className="fb-nested-field-row" key={child.id||i}><input className="form-control" value={child.label} onChange={e=>onChange({children:field.children.map((x,j)=>j===i?{...x,label:e.target.value}:x)})} placeholder="Field label"/><select className="form-control" value={child.type} onChange={e=>onChange({children:field.children.map((x,j)=>j===i?{...x,type:e.target.value}:x)})}><option value="text">Text</option><option value="number">Number</option><option value="email">Email</option><option value="date">Date</option></select><button type="button" onClick={()=>onChange({children:field.children.filter((_,j)=>j!==i)})}>×</button></div>)}
   <button type="button" className="fb-text-action" onClick={()=>onChange({children:[...(field.children||[]),{id:`child_${Date.now()}`,key:`item_${(field.children||[]).length+1}`,label:"New item field",type:"text",required:false}]})}>+ Add nested field</button>
  </div>}
  <small>These settings are saved in the form schema. The Laravel API must repeat all validation and upload checks as the final authority.</small>
 </div>;
}
