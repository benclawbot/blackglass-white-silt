// The Field Record has two actual restart anchors. A sector station is
// not a save slot and must never be advertised as one.
export function retryCopy(sector,state){
 const anchor=!sector&&Number.isInteger(state.checkpoint)&&[null,'Basin relay','Shelter breaker'][state.checkpoint];
 return anchor
  ?{checkpoint:true,action:'RETRY CHECKPOINT',summary:'Checkpoint · '+anchor,detail:'Retry keeps your time. Restart resets it at the entrance.'}
  :{checkpoint:false,action:'RETRY MISSION',summary:'No checkpoint reached.',detail:'Retry starts a fresh run at the entrance.'};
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

// A preview never navigates. Show the section *after the selection* rather
// than the first unfinished section, so another tap can browse the rest.
export function directoryState(levels,completed,selected,next){
 const target=next===levels[selected]?null:next;
 const count=levels.reduce((n,level)=>n+Number(completed.has(level.id)),0);
 const number=target?String(levels.indexOf(target)+1).padStart(2,'0'):'';
 const message=target?'Preview unfinished sector '+number+': '+target.title:
  count===levels.length?'All sectors complete':'Last unfinished sector selected';
 return {
  target,
  count:count+' / '+levels.length+' CLEAR',
  label:target?'PREVIEW '+number+' ›':count===levels.length?'ALL CLEAR':'LAST OPEN',
  description:count+' of '+levels.length+' sectors complete. '+message
 };
}
