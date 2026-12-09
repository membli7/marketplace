'use strict';
(function(root){
  function scenario({side='long',entry,stop,target,units,fees=0,balance,risk}){
    const direction=side==='long'?1:side==='short'?-1:0;
    if(!direction||![entry,stop,target,fees].every(Number.isFinite)||
      Math.min(entry,stop,target)<=0||fees<0||direction*(entry-stop)<=0||direction*(target-entry)<=0){
      throw Error('Use positive prices, a stop on the loss side and a target on the profit side of entry. Fees cannot be negative.');
    }
    const distance=direction*(entry-stop);
    let budget=null;
    if(balance!==undefined||risk!==undefined){
      if(!Number.isFinite(balance)||balance<=0||!Number.isFinite(risk)||risk<=0||risk>100)throw Error('Enter a positive account balance and risk percentage up to 100, or leave both blank.');
      budget=risk>=1 ? balance*(risk/100) : balance*risk/100;
      if(budget<=fees)throw Error('The risk budget must exceed total fees.');
      units=(budget-fees)/distance;
    }
    if(!Number.isFinite(units)||units<=0)throw Error('Enter a positive number of units.');
    const downside=distance*units+fees,upside=direction*(target-entry)*units-fees;
    const breakEven=entry+direction*fees/units,notional=entry*units,ratio=upside/downside;
    if(![downside,upside,breakEven,notional,ratio].every(Number.isFinite)||breakEven<=0)throw Error('These inputs exceed the supported calculation range or cannot reach break-even at a positive price.');
    return {units,downside,upside,breakEven,notional,ratio,budget};
  }
  const api={scenario};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.MarketplaceRisk=api;
})(globalThis);
