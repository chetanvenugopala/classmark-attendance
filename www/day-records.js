(function(root){
  function add(records,status){ records.push(status); return records; }
  function change(records,index){ if(index>=0&&index<records.length) records[index]=records[index]==='present'?'absent':'present'; return records; }
  function set(records,index,status){ if(index>=0&&index<records.length) records[index]=status; return records; }
  function remove(records,index){ if(index>=0&&index<records.length) records.splice(index,1); return records; }
  function clear(records){ records.length=0; return records; }
  const api={add,change,set,remove,clear};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.DayRecords=api;
})(typeof globalThis!=='undefined'?globalThis:this);
