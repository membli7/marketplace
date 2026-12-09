const el=id=>document.getElementById(id);
let source, capturedAt;
el('read').onclick=async()=>{
 el('export').hidden=true;
 try{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!/^https?:\/\//.test(tab.url))throw Error();
  const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>{
   const root=document.querySelector('main, [role=main], article')||document.body;
   const text=(window.getSelection().toString().trim()||root.innerText).trim();
   return {title:document.title,text:text.slice(0,60000),truncated:text.length>60000,source:location.origin+location.pathname};
  }});
  if(!result.text)throw Error();
  source=result.source; capturedAt=new Date().toISOString();
  el('origin').textContent=source;el('title').value=result.title.slice(0,200);el('body').value=result.text;el('export').hidden=false;
  el('status').textContent=result.truncated?'First 60,000 characters captured. Select a specific passage for a shorter capture.':'Review and remove any private details before export.';
 }catch{el('status').textContent='This tab could not be read. Open a regular web page and try again.'}
};
el('export').onsubmit=async e=>{
 e.preventDefault();
 const record={format:'marketplace-reader-v1',kind:el('kind').value,title:el('title').value,text:el('body').value,source,capturedAt};
 if(e.submitter?.value==='send'){
  try{
   await chrome.storage.session.set({reviewed:{record,stagedAt:Date.now()}});
   await chrome.tabs.create({url:'https://marketplace-buz-desk.workspace-998100.chatgpt.site/#imports'});
  }catch{el('status').textContent='Transfer unavailable. You can still export a file.'}
  return;
 }
 const url=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='marketplace-capture.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);el('status').textContent='Open Browser imports in Marketplace and select the exported file.';
};
