const workspace='https://marketplace-buz-desk.workspace-998100.chatgpt.site';
chrome.runtime.onMessageExternal.addListener((message,sender,respond)=>{
 if(sender.origin!==workspace||message?.action!=='read-reviewed')return;
 chrome.storage.session.get('reviewed').then(({reviewed})=>{
  respond({record:reviewed&&Date.now()-reviewed.stagedAt<15*60*1000?reviewed.record:null});
 }).catch(()=>respond({record:null}));
 return true;
});
