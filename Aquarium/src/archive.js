'use strict';
// Read the old key in place. A single JSON write contains the balance, fish,
// and market inventory so an interrupted purchase can never restore half of it.
Pond.Archive=class Archive{
  constructor(storage,key='lotus:1'){
    this.storage=storage;
    this.key=key;this.backup=key+':before-1.3.1';
    this.blocked=false;this.legacy=null;
  }
  load(now=Date.now()){
    try{
      const json=this.storage().getItem(this.key);
      if(json===null)return Pond.defaults(now);
      const raw=JSON.parse(json);
      if(!raw||![1,2,Pond.saveVersion].includes(raw.version)||!Array.isArray(raw.stock))throw Error('Unknown save format');
      if(raw.version<Pond.saveVersion){
        this.backup=this.key+(raw.version===1?':before-1.2':':before-1.3.1');
        this.legacy=json;
      }
      return Pond.sanitize(raw,now);
    }catch{
      // Do not overwrite an unreadable or newer file with a starter tank.
      this.blocked=true;return Pond.defaults(now);
    }
  }
  write(data){
    if(this.blocked)return false;
    try{
      const db=this.storage();
      if(this.legacy!==null){
        if(db.getItem(this.backup)===null)db.setItem(this.backup,this.legacy);
        this.legacy=null;
      }
      db.setItem(this.key,JSON.stringify(data));return true;
    }catch{return false;}
  }
};
