import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const enginePath = path.resolve(process.cwd(), "form_builder_components/utils/ruleEngine.js");
const source = fs.readFileSync(enginePath, "utf8");
const engineUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const { validatePage, collectActiveAnswers } = await import(engineUrl);

const group = { id:"g", key:"items", type:"repeatable", minItems:0, maxItems:4, children:[
  {id:"choice",key:"kind",type:"select",required:true,options:["A","B"]},
  {id:"multi",key:"tags",type:"multiselect",options:["x","y"]},
  {id:"date",key:"start",type:"date",required:true},
  {id:"time",key:"hour",type:"time"},
  {id:"text",key:"details",type:"textarea",required:true,validation:{minLength:3}},
  {id:"check",key:"consent",type:"checkbox",required:true},
  {id:"address",key:"address",type:"address",required:true,addressFields:["street","city"]},
  {id:"signature",key:"sign",type:"signature",required:true},
  {id:"upload",key:"attachment",type:"file",required:true,allowedTypes:[".pdf"],maxFileSizeMb:2}
]};
test("nested choice, date/time, text, checkbox, address, signature and upload values use field validation",()=>{
 const page={id:"p",fields:[group]};
 const invalid=validatePage(page,{items:[{kind:"wrong",tags:["bad"],start:"2027-02-31",hour:"25:00",details:"a",consent:false,address:{street:""},sign:"",attachment:{name:"x.exe",size:10,type:"application/octet-stream"}}]});
 assert.ok(invalid.items?.length);
 const valid=validatePage(page,{items:[{kind:"A",tags:["x"],start:"2027-01-01",hour:"09:30",details:"valid",consent:true,address:{street:"Main",city:"Accra"},sign:"data:image/png;base64,abc",attachment:{name:"doc.pdf",size:100,type:"application/pdf"}}]});
 assert.deepEqual(valid,{});
});
test("nested choice and complex answer values survive active-answer filtering",()=>{
 const form={pages:[{id:"p",fields:[group]}]};
 const row={kind:"A",tags:["x"],start:"2027-01-01",hour:"09:30",details:"valid",consent:true,address:{street:"Main"},sign:"signature",attachment:{name:"doc.pdf",size:100,type:"application/pdf"}};
 assert.deepEqual(collectActiveAnswers(form,{items:[row]}).items,[row]);
});
test("nested time fields enforce configured minimum and maximum times",()=>{
 const bounded={id:"bounded",key:"schedule",type:"repeatable",children:[
  {id:"time",key:"start",type:"time",validation:{minTime:"09:00",maxTime:"17:00"}}
 ]};
 const page={id:"p",fields:[bounded]};
 assert.ok(validatePage(page,{schedule:[{start:"08:59"}]}).schedule?.some(message=>message.includes("at or after 09:00")));
 assert.ok(validatePage(page,{schedule:[{start:"17:01"}]}).schedule?.some(message=>message.includes("at or before 17:00")));
 assert.deepEqual(validatePage(page,{schedule:[{start:"12:30"}]}),{});
});
