// The Field Record has two actual restart anchors. A sector station is
// not a save slot and must never be advertised as one.
export function retryCopy(sector,state){
 const anchor=!sector&&[null,'Basin relay','Shelter breaker'][state.checkpoint];
 return anchor
  ?{action:'RETRY CHECKPOINT',summary:'Checkpoint · '+anchor,detail:'Retry here, or restart from the beginning.'}
  :{action:'RETRY MISSION',summary:'No checkpoint reached.',detail:'Retry from the mission entrance.'};
}

// Menu layers all share the same settings controls. Traverse just the
// rendered buttons, not hidden variants or collapsed options. The browser
// handles ordinary Tab movement, including scrolling a long options sheet.
export function cycleDialog(event,panel,focused){
 if(event.code!=='Tab'||event.defaultPrevented)return;
 const active=[...panel.querySelectorAll('button, select, input')].filter(
  node=>!node.disabled&&node.tabIndex>=0&&node.getClientRects().length
 );
 if(!active.length)return;
 const outside=!active.includes(focused);
 const reverse=event.shiftKey;
 if(!outside&&focused!==(reverse?active[0]:active.at(-1)))return;
 event.preventDefault();
 (reverse?active.at(-1):active[0]).focus();
}
