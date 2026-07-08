/**
 * 02_Core.gs — Cache · Audit · Validator · Repository · DocumentNumberService
 * Single file to guarantee correct dependency order within one load.
 */

/* ════════════════════════════════════════════════════════════
   CACHE   (5-min script-cache, 90KB per-key guard)
════════════════════════════════════════════════════════════ */
var Cache = (function(){
  var cs  = CacheService.getScriptCache();
  var MAX = 90000;

  function get(k){ try{ var r=cs.get(k); return r?JSON.parse(r):null; }catch(e){ return null; } }
  function set(k,v,ttl){
    try{ var s=JSON.stringify(v); if(s.length<MAX) cs.put(k,s,ttl||CFG.CACHE_TTL); }catch(e){}
  }
  function del(k){ cs.remove(k); }
  function delByPrefix(pfx){
    // App-level registry for cache keys
    var reg=get('__CKR__')||[];
    reg.filter(function(k){ return k.indexOf(pfx)===0; }).forEach(function(k){ cs.remove(k); });
  }
  return { get:get, set:set, del:del, delByPrefix:delByPrefix };
})();

/* ════════════════════════════════════════════════════════════
   AUDIT
════════════════════════════════════════════════════════════ */
var Audit = (function(){
  function log(action,entity,id,detail){
    if(!CFG.AUDIT) return;
    try{
      var ss=SpreadsheetApp.getActiveSpreadsheet();
      var sh=ss.getSheetByName(SHEET.AUDIT_LOG);
      if(!sh){ sh=ss.insertSheet(SHEET.AUDIT_LOG); sh.appendRow(['audit_id','ts','user','action','entity','entity_id','detail']); sh.setFrozenRows(1); }
      var user=''; try{ user=Session.getActiveUser().getEmail(); }catch(e){}
      sh.appendRow([Utilities.getUuid(),new Date(),user,action,entity,String(id||''),String(detail||'')]);
    }catch(e){ console.error('Audit:'+e.message); }
  }
  return { log:log };
})();

/* ════════════════════════════════════════════════════════════
   VALIDATOR  (lean — only required + number checks)
════════════════════════════════════════════════════════════ */
var Validator = (function(){
  function validate(key, rec, isUpdate){
    var def=SCHEMA[key]; if(!def) throw new Error('Unknown schema: '+key);
    var errs=[];
    def.cols.forEach(function(c){
      var v=rec[c.name];
      var blank=(v===undefined||v===null||v==='');
      if(c.req && !isUpdate && blank && c.def===undefined){ errs.push(c.name+' required'); return; }
      if(blank) return;
      if(c.type==='n' && isNaN(Number(v))) errs.push(c.name+' must be number, got "'+v+'"');
    });
    if(errs.length) throw new Error('['+key+'] '+errs.join(' | '));
  }
  return { validate:validate };
})();

/* ════════════════════════════════════════════════════════════
   REPOSITORY  (generic CRUD, schema-driven, cached reads)
════════════════════════════════════════════════════════════ */
var Repository = (function(){

  function ss_(){ return SpreadsheetApp.getActiveSpreadsheet(); }

  /* Ensure sheet exists with correct headers */
  function sheet_(key){
    var def=SCHEMA[key];
    if(!def) throw new Error('No schema for '+key);
    var shName=(SHEET[key]||key);
    var sh=ss_().getSheetByName(shName);
    if(!sh){
      sh=ss_().insertSheet(shName);
      var hdr=def.cols.map(function(c){ return c.name; });
      var r=sh.getRange(1,1,1,hdr.length);
      r.setValues([hdr]).setFontWeight('bold')
       .setBackground(def.readonly?'#B45309':'#1E293B').setFontColor('#FFFFFF');
      sh.setFrozenRows(1);
      sh.setTabColor(def.readonly?'#D97706':'#E85D04');
    }
    return sh;
  }

  /* Cached full-table read → array of {colName:value, _row:N} */
  function all_(key){
    var ck='tbl_'+key;
    var hit=Cache.get(ck);
    if(hit) return hit;
    var def=SCHEMA[key];
    var sh=sheet_(key);
    var last=sh.getLastRow();
    if(last<2){ Cache.set(ck,[]); return []; }
    var cols=def.cols.map(function(c){ return c.name; });
    var vals=sh.getRange(2,1,last-1,cols.length).getValues();
    var rows=vals.map(function(row,i){
      var rec={_row:i+2};
      cols.forEach(function(c,ci){ rec[c]=row[ci]; });
      return rec;
    });
    Cache.set(ck,rows);
    return rows;
  }

  /* Build a row array in schema column order, applying defaults */
  function buildRow_(key, rec){
    return SCHEMA[key].cols.map(function(c){
      var v=rec[c.name];
      if(v===undefined||v===null||v==='') return (c.def!==undefined)?c.def:'';
      return v;
    });
  }

  /* PK lookup */
  function byPk_(key,pkVal){
    var pk=SCHEMA[key].pk;
    return all_(key).find(function(r){ return String(r[pk])===String(pkVal); })||null;
  }

  /* Guard against mutating archive sheets through normal ops */
  function assertWritable_(key){
    if(SCHEMA[key]&&SCHEMA[key].readonly) throw new Error(key+' is a read-only archive.');
  }

  /* ── Public API ───────────────────────────────────────────── */
  function readAll(key){ return all_(key); }
  function findByPk(key,v){ return byPk_(key,v); }

  function insert(key,rec){
    assertWritable_(key);
    Validator.validate(key,rec);
    var pk=SCHEMA[key].pk;
    if(byPk_(key,rec[pk])) throw new Error(key+': duplicate PK "'+rec[pk]+'"');
    sheet_(key).appendRow(buildRow_(key,rec));
    Cache.del('tbl_'+key);
    Audit.log('INS',key,rec[pk]);
    return rec;
  }

  function insertMany(key,rows){
    assertWritable_(key);
    if(!rows||!rows.length) return 0;
    var sh=sheet_(key);
    var n=rows.length, BATCH=CFG.BATCH_WRITE;
    for(var i=0;i<n;i+=BATCH){
      var chunk=rows.slice(i,i+BATCH);
      var vals=chunk.map(function(r){ return buildRow_(key,r); });
      sh.getRange(sh.getLastRow()+1,1,vals.length,vals[0].length).setValues(vals);
    }
    Cache.del('tbl_'+key);
    Audit.log('INS_MANY',key,n);
    return n;
  }

  /* insertManyArchive: bypasses assertWritable_, used for archive import */
  function insertManyArchive(key,rows){
    if(!rows||!rows.length) return 0;
    var sh=sheet_(key);
    var n=rows.length, BATCH=CFG.BATCH_WRITE;
    for(var i=0;i<n;i+=BATCH){
      var chunk=rows.slice(i,i+BATCH);
      var vals=chunk.map(function(r){ return buildRow_(key,r); });
      sh.getRange(sh.getLastRow()+1,1,vals.length,vals[0].length).setValues(vals);
    }
    Cache.del('tbl_'+key);
    return n;
  }

  /* Upsert: update if exists, insert if not */
  function upsert(key,rec){
    assertWritable_(key);
    Validator.validate(key,rec,true);
    var pk=SCHEMA[key].pk;
    var existing=byPk_(key,rec[pk]);
    if(!existing) return insert(key,rec);
    var merged=Object.assign({},existing,rec);
    var sh=sheet_(key);
    sh.getRange(existing._row,1,1,SCHEMA[key].cols.length).setValues([buildRow_(key,merged)]);
    Cache.del('tbl_'+key);
    Audit.log('UPD',key,rec[pk]);
    return merged;
  }

  function update(key,pkVal,patch){
    assertWritable_(key);
    var existing=byPk_(key,pkVal);
    if(!existing) throw new Error(key+': not found "'+pkVal+'"');
    var merged=Object.assign({},existing,patch);
    var sh=sheet_(key);
    sh.getRange(existing._row,1,1,SCHEMA[key].cols.length).setValues([buildRow_(key,merged)]);
    Cache.del('tbl_'+key);
    Audit.log('UPD',key,pkVal);
    return merged;
  }

  function query(key,fn){ return all_(key).filter(fn); }

  function invalidate(key){ Cache.del('tbl_'+key); }

  return { readAll:readAll, findByPk:findByPk, insert:insert, insertMany:insertMany,
           insertManyArchive:insertManyArchive, upsert:upsert, update:update,
           query:query, invalidate:invalidate };
})();

/* ════════════════════════════════════════════════════════════
   DOCUMENT NUMBER SERVICE  (gap-free, lock-protected)
════════════════════════════════════════════════════════════ */
var DocNum = (function(){
  var P=PropertiesService.getScriptProperties();

  function fy(d){
    d=d||new Date();
    var y=d.getFullYear(),m=d.getMonth()+1;
    var s=(m>=4)?y:y-1;
    return String(s).slice(-2)+'-'+String(s+1).slice(-2);
  }
  function next(prefix,d){
    var k='DN_'+prefix+'_'+fy(d);
    var lock=LockService.getScriptLock();
    lock.waitLock(10000);
    try{
      var n=Number(P.getProperty(k)||'0')+1;
      P.setProperty(k,String(n));
      return prefix+'/'+fy(d)+'/'+String(n).padStart(4,'0');
    }finally{ lock.releaseLock(); }
  }
  return {
    saleBillNo: function(d){ return next('DMS',d); },
    poNo:       function(d){ return next('PO',d); },
    paymentId:  function(d){ return next('PAY',d); },
    rateId:     function(){ return next('RID',new Date()); }
  };
})();
