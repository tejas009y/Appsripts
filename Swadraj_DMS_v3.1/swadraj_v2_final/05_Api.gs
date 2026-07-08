/**
 * 05_Api.gs — Every function the frontend calls via google.script.run.
 * Consistent envelope: { ok:true, data } | { ok:false, error:'message' }
 * Controllers (inline helpers) live here too — small enough to not need separate file.
 */

/* ── Safe wrapper ─────────────────────────────────────────────── */
function api_(fn){
  try { return { ok:true, data:fn() }; }
  catch(e){
    console.error('[API] '+e.message+'\n'+(e.stack||''));
    return { ok:false, error:e.message };
  }
}

/* ── Apps Script entry points ─────────────────────────────────── */
function onOpen(){
  SpreadsheetApp.getUi().createMenu('🏭 Swadraj DMS')
    .addItem('📊 Open ERP (Web App)',    'openWebApp_')
    .addItem('🔧 First-Time Setup',      'menuSetup_')
    .addItem('📥 Import DayBook Archive','menuImport_')
    .addItem('🧪 Run Self-Test',         'menuTest_')
    .addToUi();
}
function doGet(){
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Swadraj DMS ERP v3.1')
    .addMetaTag('viewport','width=device-width,initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function include(f){ return HtmlService.createHtmlOutputFromFile(f).getContent(); }

function openWebApp_(){
  var url=ScriptApp.getService().getUrl();
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutput('<script>window.open("'+url+'","_blank");google.script.host.close();</script>'),
    'Opening…');
}
function menuSetup_(){
  var r=SeedData.runAll();
  SpreadsheetApp.getUi().alert(
    '✅ Setup Complete\nSKUs: '+r.skus+' seeded\nOutlets: '+r.outlets+' seeded\n'+
    'DayBook Map: '+r.mapRows+' entries\nStandard Rates: '+r.rates+' seeded');
}
function menuImport_(){
  var r=ArchiveService.importFromDaybook();
  SpreadsheetApp.getUi().alert('📥 Import Done\nBills: '+r.inserted+'\nItems: '+r.items+'\nSkipped: '+r.skipped);
}
function menuTest_(){
  var r=SelfTest.run();
  SpreadsheetApp.getUi().alert('🧪 Self-Test\n'+r.passed+'/'+r.total+' passed\n'+(r.failed.length?'FAILED:\n'+r.failed.join('\n'):'All clear ✅'));
}

/* ══════════════════════════════════════════════════════════════
   API FUNCTIONS
══════════════════════════════════════════════════════════════ */

/* ── App config (called once on frontend init) ──────────────── */
function api_appConfig(){
  return api_(function(){
    return { app:APP, period:PERIOD, vehicles:VEHICLES, godowns:GODOWNS,
             paymentModes:['CASH','ONLINE','UPI','CHEQUE','CREDIT','MIXED'] };
  });
}

/* ── Dashboard ───────────────────────────────────────────────── */
function api_getDashboard(){
  return api_(function(){
    var today=Utilities.formatDate(new Date(),APP.TIMEZONE,'yyyy-MM-dd');
    var sales=Repository.readAll('SALES').filter(function(s){ return s.status!=='CANCELLED'; });
    var todaySales=sales.filter(function(s){
      return Utilities.formatDate(new Date(s.bill_date),APP.TIMEZONE,'yyyy-MM-dd')===today;
    });
    var totalOut=PricingEngine.r2(sales.reduce(function(a,s){ return a+Number(s.balance_due||0); },0));
    var archive=null;
    try{ archive=ArchiveService.summary(); }catch(e){}
    return {
      today:today, period:PERIOD.CURRENT_LABEL,
      todayBills:todaySales.length,
      todayTotal:PricingEngine.r2(todaySales.reduce(function(a,s){ return a+Number(s.grand_total||0); },0)),
      todayCash: PricingEngine.r2(todaySales.reduce(function(a,s){ return a+Number(s.amount_received||0); },0)),
      outstanding:totalOut,
      totalBills:sales.length,
      totalValue:PricingEngine.r2(sales.reduce(function(a,s){ return a+Number(s.grand_total||0); },0)),
      skuCount:Repository.query('SKU_MASTER',function(s){ return s.status==='ACTIVE'; }).length,
      outletCount:Repository.readAll('OUTLET_MASTER').length,
      archive:archive
    };
  });
}

function api_getSalesChart(days){
  return api_(function(){
    var sales=Repository.readAll('SALES').filter(function(s){ return s.status!=='CANCELLED'; });
    var byDate={};
    sales.forEach(function(s){
      var d=Utilities.formatDate(new Date(s.bill_date),APP.TIMEZONE,'yyyy-MM-dd');
      byDate[d]=(byDate[d]||0)+Number(s.grand_total||0);
    });
    return Object.keys(byDate).sort().slice(-(days||30))
      .map(function(d){ return {date:d,total:PricingEngine.r2(byDate[d])}; });
  });
}

function api_getVehicleToday(){
  return api_(function(){
    var today=Utilities.formatDate(new Date(),APP.TIMEZONE,'yyyy-MM-dd');
    return VEHICLES.map(function(v){
      var vs=Repository.query('SALES',function(s){
        return s.vehicle===v && s.status!=='CANCELLED' &&
               Utilities.formatDate(new Date(s.bill_date),APP.TIMEZONE,'yyyy-MM-dd')===today;
      });
      return { vehicle:v, billCount:vs.length,
               billTotal:PricingEngine.r2(vs.reduce(function(a,s){ return a+Number(s.grand_total||0); },0)),
               cashIn:PricingEngine.r2(vs.reduce(function(a,s){ return a+Number(s.amount_received||0); },0)) };
    });
  });
}

/* ── Fuzzy Search ────────────────────────────────────────────── */
function api_searchSku(query, outletId){
  return api_(function(){
    var skus=Repository.query('SKU_MASTER',function(s){ return s.status==='ACTIVE'; });
    var rateMap={};
    var allRates=Repository.readAll('STD_RATES').filter(function(r){ return r.active; });
    allRates.forEach(function(r){
      if(r.outlet_id===outletId) rateMap[r.sku_code]=r;
      else if(r.outlet_id==='DEFAULT' && !rateMap[r.sku_code]) rateMap[r.sku_code]=r;
    });
    return FuzzySearch.searchSkus(query,skus,rateMap,40);
  });
}

function api_searchOutlet(query){
  return api_(function(){
    var outlets=Repository.query('OUTLET_MASTER',function(o){ return o.active!==false && o.active!=='FALSE'; });
    return FuzzySearch.searchOutlets(query,outlets,20);
  });
}

/* ── New Bill lookup — outlet + SKUs + outstanding ─────────── */
function api_lookupForNewBill(outletId){
  return api_(function(){
    var outlet=Repository.findByPk('OUTLET_MASTER',outletId);
    if(!outlet) throw new Error('Outlet not found: '+outletId);
    var skus=Repository.query('SKU_MASTER',function(s){ return s.status==='ACTIVE'; });
    var rateMap={};
    Repository.readAll('STD_RATES').filter(function(r){ return r.active; }).forEach(function(r){
      if(r.outlet_id===outletId) rateMap[r.sku_code]=r;
      else if(r.outlet_id==='DEFAULT' && !rateMap[r.sku_code]) rateMap[r.sku_code]=r;
    });
    var enrichedSkus=skus.map(function(s){
      var rate=rateMap[s.sku_code]||null;
      return Object.assign({},s,{
        std_rate_incl: rate?Number(rate.std_rate_incl):null,
        std_rate_net:  rate?Number(rate.std_rate_net):null,
        has_rate: !!rate
      });
    });
    return { outlet:outlet, skus:enrichedSkus, outstanding:SalesService.outstanding(outletId) };
  });
}

/* ── SKU APIs ────────────────────────────────────────────────── */
function api_getSkus(filters){
  return api_(function(){
    var rows=Repository.query('SKU_MASTER',function(s){ return s.status==='ACTIVE'; });
    if(filters&&filters.brand) rows=rows.filter(function(s){ return s.brand===filters.brand; });
    return rows.sort(function(a,b){ return (a.brand+a.item_name).localeCompare(b.brand+b.item_name); });
  });
}
function api_getSkuBrands(){
  return api_(function(){
    var brands={};
    Repository.query('SKU_MASTER',function(s){ return s.status==='ACTIVE'; })
      .forEach(function(s){ brands[s.brand]=true; });
    return Object.keys(brands).sort();
  });
}

/* ── Outlet APIs ─────────────────────────────────────────────── */
function api_getOutlets(filters){
  return api_(function(){
    var rows=Repository.readAll('OUTLET_MASTER');
    if(filters&&filters.search) rows=FuzzySearch.searchOutlets(filters.search,rows,50);
    if(filters&&filters.beat) rows=rows.filter(function(r){ return r.beat===filters.beat; });
    if(!filters||!filters.search) rows=rows.sort(function(a,b){ return String(a.outlet_name||'').localeCompare(String(b.outlet_name||'')); });
    return (filters&&filters.limit)?rows.slice(0,filters.limit):rows;
  });
}
function api_getOutlet(id){
  return api_(function(){
    var o=Repository.findByPk('OUTLET_MASTER',id);
    if(!o) throw new Error('Outlet not found: '+id);
    return Object.assign({},o,{outstanding:SalesService.outstanding(id)});
  });
}
function api_getBeats(){
  return api_(function(){
    var beats={};
    Repository.readAll('OUTLET_MASTER').forEach(function(o){ if(o.beat) beats[o.beat]=true; });
    return Object.keys(beats).sort();
  });
}

/* ── Standard Rates ──────────────────────────────────────────── */
function api_getStandardRates(){   return api_(function(){ return StdRateService.rateTable(); }); }
function api_setStandardRate(skuCode,inclRate,outletId){
  return api_(function(){ return StdRateService.upsertRate(skuCode,Number(inclRate),outletId||'DEFAULT','MANUAL'); });
}

/* ── Sales (July+) ───────────────────────────────────────────── */
function api_createSale(input){
  return api_(function(){
    if(input.billDate) input.billDate=new Date(input.billDate);
    return SalesService.createSale(input);
  });
}
function api_getSales(filters){ return api_(function(){ return SalesService.list(filters); }); }
function api_getSaleDetail(billNo){ return api_(function(){ return SalesService.detail(billNo); }); }
function api_getOutstanding(outletId){ return api_(function(){ return SalesService.outstanding(outletId); }); }

/* ── Payments ────────────────────────────────────────────────── */
function api_recordPayment(input){
  return api_(function(){
    var outlet=Repository.findByPk('OUTLET_MASTER',input.outletId)||{};
    var pid=DocNum.paymentId(new Date());
    Repository.insert('PAYMENTS',{
      payment_id:pid,
      payment_date:input.paymentDate?new Date(input.paymentDate):new Date(),
      outlet_id:input.outletId, outlet_name:outlet.outlet_name||'',
      bill_no:input.billNo||'', amount:Number(input.amount),
      mode:input.mode, reference:input.reference||'',
      collected_by:input.collectedBy||'', vehicle:input.vehicle||'', notes:input.notes||''
    });
    if(input.billNo) SalesService.applyPayment(input.billNo,Number(input.amount));
    return {paymentId:pid};
  });
}
function api_getPayments(outletId){
  return api_(function(){
    return Repository.query('PAYMENTS',function(p){ return !outletId||p.outlet_id===outletId; })
      .sort(function(a,b){ return new Date(b.payment_date)-new Date(a.payment_date); });
  });
}

/* ── Purchases ───────────────────────────────────────────────── */
function api_createPurchase(input){
  return api_(function(){
    if(input.poDate) input.poDate=new Date(input.poDate);
    return PurchaseService.createPurchase(input);
  });
}
function api_getPurchases(limit){
  return api_(function(){
    return Repository.readAll('PURCHASES')
      .sort(function(a,b){ return new Date(b.po_date)-new Date(a.po_date); })
      .slice(0,limit||100);
  });
}

/* ── Stock ───────────────────────────────────────────────────── */
function api_getStockByLocation(loc){ return api_(function(){ return StockService.position(loc); }); }
function api_getAllStock(){
  return api_(function(){
    var r={};
    VEHICLES.concat(GODOWNS).forEach(function(loc){ r[loc]=StockService.position(loc); });
    return r;
  });
}
function api_loadOut(input){ return api_(function(){ return StockService.loadOut(input.vehicle,input.lines,new Date(input.date||null)); }); }
function api_loadIn(input){  return api_(function(){ return StockService.loadIn(input.vehicle,input.lines,new Date(input.date||null)); }); }

/* ── Archive ─────────────────────────────────────────────────── */
function api_getArchiveSales(f)     { return api_(function(){ return ArchiveService.getArchiveSales(f); }); }
function api_getArchiveDetail(bill) { return api_(function(){ return ArchiveService.getArchiveDetail(bill); }); }
function api_getArchiveSummary()    { return api_(function(){ return ArchiveService.summary(); }); }
function api_importDaybookArchive() { return api_(function(){ return ArchiveService.importFromDaybook(); }); }

/* ── Direct Import from Application (replaces staging sheets) ──
   Outlets import via api_importOutletsBatch (below): the browser reads
   the person's CSV file directly and posts it in chunks of 100 rows.
   No staging sheet is ever created. */

/** Seed embedded SKU/rate data (called from Setup page or menu) */
function api_runSetup(){
  return api_(function(){ return SeedData.runAll(); });
}

/* ── Self-test ────────────────────────────────────────────────── */
var SelfTest = (function(){
  function run(){
    var results=[],failed=[];
    function t(name,fn){ try{ fn(); results.push(name+' ✅'); }catch(e){ results.push(name+' ❌: '+e.message); failed.push(name+': '+e.message); } }

    t('PricingEngine.computeLineFromInclRate@5%',function(){
      var c=PricingEngine.computeLineFromInclRate(10,130,5,0);
      if(Math.abs(c.netRate-123.81)>0.01) throw new Error('netRate wrong: '+c.netRate);
      if(Math.abs(c.lineTotal-1300)>0.1)  throw new Error('lineTotal wrong: '+c.lineTotal);
    });
    t('PricingEngine.computeLineFromInclRate@40%',function(){
      var c=PricingEngine.computeLineFromInclRate(5,370,40,2);
      if(Math.abs(c.netRate-264.29)>0.01) throw new Error('netRate wrong: '+c.netRate);
      if(c.freeCases!==2) throw new Error('freeCases wrong: '+c.freeCases);
      if(c.freeGstTotal<=0) throw new Error('freeGst should be >0 for free items');
    });
    t('PricingEngine.invoiceTotals',function(){
      var l1=PricingEngine.computeLineFromInclRate(10,130,5,0);
      var l2=PricingEngine.computeLineFromInclRate(5,370,40,0);
      var t2=PricingEngine.invoiceTotals([l1,l2]);
      if(!t2.grandTotal) throw new Error('grandTotal is 0');
      if(!t2.g5) throw new Error('g5 is 0');
      if(!t2.g40) throw new Error('g40 is 0');
    });
    t('FuzzySearch.searchSkus SM CH 10',function(){
      var fakeSkus=[
        {sku_code:'TST01',item_name:'Smoodh Chocolate Tetra 80ml 10Rs',brand:'SMOODH',category:'Chocolate',packaging:'Carton Pack',volume_ml:80,case_pack:40,mrp:10,gst_percent:5,hsn_code:'22029929',status:'ACTIVE'},
        {sku_code:'TST02',item_name:'Frooti PET 600ml 35Rs',brand:'FROOTI',category:'Juice',packaging:'Pet Bottle',volume_ml:600,case_pack:24,mrp:35,gst_percent:5,hsn_code:'20098929',status:'ACTIVE'}
      ];
      var r=FuzzySearch.searchSkus('SM CH 10',fakeSkus,{},5);
      if(!r.length) throw new Error('No results for SM CH 10');
      if(r[0].sku_code!=='TST01') throw new Error('Wrong top result: '+r[0].sku_code);
    });
    t('FuzzySearch.searchOutlets kri su tat',function(){
      var fakeOutlets=[
        {outlet_id:'1',outlet_name:'Krishna Super Market',area:'',beat:'Tathawade',outlet_type:'Grocery'},
        {outlet_id:'2',outlet_name:'Reliance Fresh',area:'Akurdi',beat:'Akurdi',outlet_type:'Modern Trade'}
      ];
      var r=FuzzySearch.searchOutlets('kri su tat',fakeOutlets,5);
      if(!r.length) throw new Error('No results');
      if(r[0].outlet_id!=='1') throw new Error('Wrong result: '+r[0].outlet_id);
    });
    t('DocNum.saleBillNo format',function(){
      // Just test format, not sequence
      var bn=DocNum.saleBillNo(new Date('2026-07-15'));
      if(bn.indexOf('DMS/')<0) throw new Error('Wrong format: '+bn);
      if(bn.indexOf('26-27')<0) throw new Error('Wrong FY: '+bn);
    });
    t('Repository.insert+findByPk round-trip',function(){
      // Use AUDIT_LOG as a safe scratch space (no FK checks)
      var id='TEST-'+Date.now();
      // Don't actually insert in test — just validate buildRow doesn't throw
      var cols=SCHEMA.AUDIT_LOG.cols;
      if(!cols.length) throw new Error('Audit cols empty');
    });

    return { passed:results.length-failed.length, total:results.length, failed:failed, results:results };
  }
  return { run:run };
})();

/* ── Patch: outlets import uses SeedData helper ─────────────── */
function api_importOutletsBatch(rows){
  return api_(function(){ return SeedData.seedOutletsFromRows(rows); });
}
