/**
 * 04_Services.gs — Domain services.
 * StandardRateService · ArchiveService · SalesService · StockService · PurchaseService
 */

/* ════════════════════════════════════════════════════════════
   STANDARD RATE SERVICE
   Rates are stored INCLUSIVE of GST (what outlet pays per case).
   Resolution: outlet-specific → DEFAULT.
════════════════════════════════════════════════════════════ */
var StdRateService = (function(){

  function activeRates_(skuCode){
    return Repository.query('STD_RATES',function(r){
      return String(r.sku_code)===String(skuCode) && r.active===true;
    });
  }

  /** Returns the best rate row for sku + outlet. */
  function getRate(skuCode, outletId){
    var rows=activeRates_(skuCode);
    if(outletId){
      var specific=rows.find(function(r){ return String(r.outlet_id)===String(outletId); });
      if(specific) return specific;
    }
    return rows.find(function(r){ return r.outlet_id==='DEFAULT'; })||null;
  }

  /** Returns inclusive rate number or throws. */
  function inclRate(skuCode, outletId){
    var row=getRate(skuCode,outletId);
    if(!row) throw new Error('No standard rate for SKU "'+skuCode+'". Set it in Standard Rates.');
    return Number(row.std_rate_incl);
  }

  /** Rate table enriched with SKU info for the UI. */
  function rateTable(){
    var rates=Repository.readAll('STD_RATES');
    var skuMap={};
    Repository.readAll('SKU_MASTER').forEach(function(s){ skuMap[s.sku_code]=s; });
    return rates.filter(function(r){ return r.active; }).map(function(r){
      var s=skuMap[r.sku_code]||{};
      return Object.assign({},r,{
        item_name: s.item_name||r.sku_code,
        brand:     s.brand||'',
        packaging: s.packaging||'',
        mrp:       s.mrp||0,
        case_pack: s.case_pack||0,
        volume_ml: s.volume_ml||0
      });
    }).sort(function(a,b){ return (a.brand+a.item_name).localeCompare(b.brand+b.item_name); });
  }

  /** Upsert a rate (deactivate old, insert new). */
  function upsertRate(skuCode, inclRateVal, outletId, source){
    outletId = outletId||'DEFAULT';
    source   = source||'MANUAL';
    var gst  = PricingEngine.gstForSku(skuCode);
    var net  = PricingEngine.r2(inclRateVal/(1+gst/100));

    // Deactivate existing
    var existing=Repository.query('STD_RATES',function(r){
      return String(r.sku_code)===String(skuCode) &&
             String(r.outlet_id)===String(outletId) && r.active;
    });
    existing.forEach(function(r){
      Repository.update('STD_RATES',r.rate_id,{active:false});
    });

    return Repository.insert('STD_RATES',{
      rate_id:       DocNum.rateId(),
      sku_code:      skuCode,
      outlet_id:     outletId,
      daybook_name:  '',
      std_rate_net:  net,
      gst_pct:       gst,
      std_rate_incl: PricingEngine.r2(inclRateVal),
      effective_from:new Date(),
      active:        true,
      source:        source
    });
  }

  /** Bulk seed (skips SKUs that already have a DEFAULT rate). */
  function bulkSeed(ratesArr){
    var ins=0,skip=0;
    ratesArr.forEach(function(r){
      var exists=Repository.query('STD_RATES',function(row){
        return String(row.sku_code)===String(r.sku_code) && row.outlet_id==='DEFAULT' && row.active;
      }).length>0;
      if(exists){ skip++; return; }
      var gst = r.gst_pct;
      var net = PricingEngine.r2(r.std_rate_net);
      var inc = PricingEngine.r2(net*(1+gst/100));
      try{
        Repository.insert('STD_RATES',{
          rate_id:       DocNum.rateId(),
          sku_code:      r.sku_code,
          outlet_id:     'DEFAULT',
          daybook_name:  r.daybook_name||'',
          std_rate_net:  net,
          gst_pct:       gst,
          std_rate_incl: inc,
          effective_from:new Date('2026-07-01'),
          active:        true,
          source:        'DAYBOOK'
        });
        ins++;
      }catch(e){ console.error('RateSeed '+r.sku_code+': '+e.message); }
    });
    return {inserted:ins,skipped:skip};
  }

  /** Builds rateMap {sku_code → rate_row} for DEFAULT outlet (used in API). */
  function defaultRateMap(){
    var map={};
    Repository.readAll('STD_RATES').filter(function(r){ return r.active; }).forEach(function(r){
      if(r.outlet_id==='DEFAULT') map[r.sku_code]=r;
    });
    return map;
  }

  return { getRate:getRate, inclRate:inclRate, rateTable:rateTable,
           upsertRate:upsertRate, bulkSeed:bulkSeed, defaultRateMap:defaultRateMap };
})();

/* ════════════════════════════════════════════════════════════
   ARCHIVE SERVICE  (DayBook May–Jun 2026)
════════════════════════════════════════════════════════════ */
var ArchiveService = (function(){
  var RAW_SHEET='_DAYBOOK_RAW';

  function parseDaybook_(){
    var ss=SpreadsheetApp.getActiveSpreadsheet();
    var sh=ss.getSheetByName(RAW_SHEET);
    if(!sh) throw new Error('Paste Tally DayBook "Sales Register" into a sheet named "'+RAW_SHEET+'".');
    var vals=sh.getDataRange().getValues();
    var invoices=[]; var cur=null;
    var SKIP_WORDS=['GST','ROUND','SALES','OUTPUT','INPUT','CGST','SGST','NET'];

    for(var i=0;i<vals.length;i++){
      var row=vals[i];
      var vch=String(row[6]||'').trim();
      var part=String(row[1]||'').trim();
      var date=row[0];

      if(vch==='Sales'){
        cur={ date: date instanceof Date?date:new Date(date),
              customer:part, vch_no:String(row[7]||'').trim(),
              debit:Number(row[8]||0), items:[] };
        invoices.push(cur);
      } else if(cur && !row[0] && row[2]!=='' && row[3]!==''){
        var skip=SKIP_WORDS.some(function(w){ return part.toUpperCase().indexOf(w)!==-1; });
        if(!skip && part){
          var rate=parseFloat(String(row[3]).replace(/[^0-9.]/g,''))||0;
          var ltot=parseFloat(String(row[4]||'').replace(/[^0-9.]/g,''))||0;
          var qstr=String(row[2]||'').trim();
          var qty=parseFloat(qstr.split('-')[0].trim())||0;
          if(rate>0) cur.items.push({product:part,qty_str:qstr,qty:qty,net_rate:rate,line_net:ltot||PricingEngine.r2(qty*rate)});
        }
      }
    }
    return invoices.filter(function(inv){ return inv.items.length>0; });
  }

  function outletLookup_(){
    var map={};
    Repository.readAll('OUTLET_MASTER').forEach(function(o){
      var k=String(o.outlet_name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
      map[k]=o.outlet_id;
    });
    return map;
  }
  function matchOutlet_(name,lookup){
    var k=String(name||'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,20);
    return lookup[k]||'';
  }
  function skuLookup_(){
    var m={};
    Repository.readAll('DAYBOOK_MAP').forEach(function(r){ m[r.daybook_name.toLowerCase().trim()]=r.sku_code; });
    return m;
  }
  function gstLookup_(){
    var m={};
    Repository.readAll('SKU_MASTER').forEach(function(s){ m[s.sku_code]=Number(s.gst_percent); });
    return m;
  }

  function importFromDaybook(){
    var invoices=parseDaybook_();
    var outLookup=outletLookup_();
    var skuLookup=skuLookup_();
    var gstLookup=gstLookup_();
    var existing={};
    Repository.readAll('SALES_ARCHIVE').forEach(function(r){ existing[r.bill_no]=true; });

    var saleRows=[],itemRows=[],skipped=0,lc=0;
    invoices.forEach(function(inv){
      if(existing[inv.vch_no]){ skipped++; return; }
      var outId=matchOutlet_(inv.customer,outLookup);
      var g5=0,g12=0,g40=0,netTot=0;

      inv.items.forEach(function(item){
        var sku=skuLookup[item.product.toLowerCase().trim()]||'';
        var gp=sku?(gstLookup[sku]||0):0;
        var lg=PricingEngine.r2(item.line_net*gp/100);
        netTot+=item.line_net;
        if(gp===5) g5+=lg; else if(gp===12) g12+=lg; else if(gp===40) g40+=lg;
        lc++;
        itemRows.push({
          line_id:inv.vch_no+'-L'+lc, bill_no:inv.vch_no,
          daybook_name:item.product, sku_code:sku,
          qty_str:item.qty_str, qty_cases:item.qty,
          net_rate:item.net_rate, line_net:item.line_net, gst_pct:gp
        });
      });
      saleRows.push({
        bill_no:inv.vch_no, bill_date:inv.date, customer_name:inv.customer,
        outlet_id:outId, total_net:PricingEngine.r2(netTot),
        gst_5_amount:PricingEngine.r2(g5), gst_12_amount:PricingEngine.r2(g12),
        gst_40_amount:PricingEngine.r2(g40), total_gst:PricingEngine.r2(g5+g12+g40),
        grand_total:inv.debit, source:'DAYBOOK_IMPORT'
      });
    });
    Repository.insertManyArchive('SALES_ARCHIVE',saleRows);
    Repository.insertManyArchive('SALE_ITEMS_ARCHIVE',itemRows);
    return {inserted:saleRows.length,items:itemRows.length,skipped:skipped,total:invoices.length};
  }

  function getArchiveSales(filters){
    filters=filters||{};
    var rows=Repository.readAll('SALES_ARCHIVE');
    if(filters.from){ var f=new Date(filters.from); rows=rows.filter(function(r){ return new Date(r.bill_date)>=f; }); }
    if(filters.to)  { var t=new Date(filters.to); t.setHours(23,59,59); rows=rows.filter(function(r){ return new Date(r.bill_date)<=t; }); }
    if(filters.search){
      var q=filters.search.toLowerCase();
      rows=rows.filter(function(r){ return String(r.customer_name||'').toLowerCase().indexOf(q)!==-1||String(r.bill_no||'').toLowerCase().indexOf(q)!==-1; });
    }
    rows.sort(function(a,b){ return new Date(b.bill_date)-new Date(a.bill_date); });
    return filters.limit?rows.slice(0,filters.limit):rows;
  }

  function getArchiveDetail(billNo){
    var sale=Repository.findByPk('SALES_ARCHIVE',billNo);
    if(!sale) throw new Error('Archive bill not found: '+billNo);
    var items=Repository.query('SALE_ITEMS_ARCHIVE',function(r){ return r.bill_no===billNo; });
    var skuMap={};
    Repository.readAll('SKU_MASTER').forEach(function(s){ skuMap[s.sku_code]=s; });
    return { sale:sale, items:items.map(function(i){
      var s=skuMap[i.sku_code]||{};
      return Object.assign({},i,{item_name:s.item_name||i.daybook_name,brand:s.brand||''});
    })};
  }

  function summary(){
    var rows=Repository.readAll('SALES_ARCHIVE');
    var totSales=0,totGst=0;
    rows.forEach(function(r){ totSales+=Number(r.grand_total||0); totGst+=Number(r.total_gst||0); });
    return { totalBills:rows.length, totalSales:PricingEngine.r2(totSales), totalGst:PricingEngine.r2(totGst), period:PERIOD.ARCHIVE_LABEL };
  }

  return { importFromDaybook:importFromDaybook, getArchiveSales:getArchiveSales,
           getArchiveDetail:getArchiveDetail, summary:summary };
})();

/* ════════════════════════════════════════════════════════════
   SALES SERVICE
════════════════════════════════════════════════════════════ */
var SalesService = (function(){

  function createSale(input){
    var outlet=Repository.findByPk('OUTLET_MASTER',input.outletId);
    if(!outlet) throw new Error('Outlet not found: '+input.outletId);
    if(!input.lines||!input.lines.length) throw new Error('No sale lines provided.');

    var billDate=input.billDate?new Date(input.billDate):new Date();
    var billNo  =DocNum.saleBillNo(billDate);
    var hasFree =input.lines.some(function(l){ return Number(l.freeCases||0)>0; });

    // Compute each line
    var computed=input.lines.map(function(l,idx){
      var qty   = Number(l.qtyCases||0);
      var free  = Number(l.freeCases||0);
      var incl  = l.stdRateInclOverride ? Number(l.stdRateInclOverride) : StdRateService.inclRate(l.skuCode,input.outletId);
      var gst   = PricingEngine.gstForSku(l.skuCode);
      var sku   = Repository.findByPk('SKU_MASTER',l.skuCode)||{};
      var c     = PricingEngine.computeLineFromInclRate(qty,incl,gst,free);
      c.skuCode = l.skuCode;
      c.itemName= sku.item_name||l.skuCode;
      c.lineId  = billNo+'-'+String(idx+1).padStart(2,'0');
      return c;
    });

    var totals  = PricingEngine.invoiceTotals(computed);
    var recv    = Number(input.amountReceived||0);
    var balance = PricingEngine.r2(totals.grandTotal-recv);

    Repository.insert('SALES',{
      bill_no:billNo, bill_date:billDate,
      outlet_id:input.outletId, outlet_name:outlet.outlet_name||'',
      vehicle:input.vehicle||'',
      taxable_amount:totals.taxable, gst_5_amount:totals.g5,
      gst_12_amount:totals.g12, gst_40_amount:totals.g40,
      total_gst_amount:totals.gTotal, round_off:totals.roundOff,
      grand_total:totals.grandTotal, payment_mode:input.paymentMode||'CREDIT',
      amount_received:recv, balance_due:balance,
      has_free_items:hasFree, status:'POSTED',
      notes:input.notes||'', created_by:input.createdBy||'',
      created_at:new Date()
    });

    var itemRows=computed.map(function(c){
      return {
        line_id:c.lineId, bill_no:billNo, sku_code:c.skuCode,
        item_name:c.itemName, qty_cases:c.qtyCases, free_cases:c.freeCases,
        std_rate_incl:c.stdRateIncl, net_rate:c.netRate, gst_pct:c.gstPct,
        taxable_amount:c.taxable, cgst_pct:c.cgstPct, sgst_pct:c.sgstPct,
        cgst_amount:c.cgst, sgst_amount:c.sgst, line_gst_total:c.gstTotal,
        line_total:c.lineTotal, free_gst_taxable:c.freeTaxable,
        free_cgst_amount:c.freeCgst, free_sgst_amount:c.freeSgst
      };
    });
    Repository.insertMany('SALE_ITEMS',itemRows);

    // Stock ledger exits
    var ledger=computed.map(function(c){
      return { ledger_id:Utilities.getUuid(), txn_date:billDate,
               sku_code:c.skuCode, item_name:c.itemName,
               movement_type:'SALE', location:input.vehicle||'COUNTER',
               qty_cases:-(c.qtyCases+c.freeCases), ref_doc:billNo };
    });
    Repository.insertMany('STOCK_LEDGER',ledger);

    return {billNo:billNo,totals:totals,balance:balance,lines:computed,hasFree:hasFree};
  }

  function applyPayment(billNo,amount){
    var s=Repository.findByPk('SALES',billNo);
    if(!s) throw new Error('Bill not found: '+billNo);
    return Repository.update('SALES',billNo,{
      balance_due: PricingEngine.r2(Number(s.balance_due)-amount),
      amount_received: PricingEngine.r2(Number(s.amount_received)+amount)
    });
  }

  function outstanding(outletId){
    return PricingEngine.r2(
      Repository.query('SALES',function(s){ return s.outlet_id===outletId&&s.status!=='CANCELLED'; })
        .reduce(function(acc,s){ return acc+Number(s.balance_due||0); },0)
    );
  }

  function detail(billNo){
    var sale=Repository.findByPk('SALES',billNo);
    if(!sale) throw new Error('Bill not found: '+billNo);
    var outlet=Repository.findByPk('OUTLET_MASTER',sale.outlet_id)||{};
    var items =Repository.query('SALE_ITEMS',function(i){ return i.bill_no===billNo; });
    var pays  =Repository.query('PAYMENTS',function(p){ return p.bill_no===billNo; });
    var skuMap={};
    Repository.readAll('SKU_MASTER').forEach(function(s){ skuMap[s.sku_code]=s; });
    return { sale:sale, outlet:outlet, payments:pays,
      items:items.map(function(i){ return Object.assign({},i,{sku_info:skuMap[i.sku_code]||{}}); }) };
  }

  function list(filters){
    filters=filters||{};
    var rows=Repository.readAll('SALES').filter(function(s){ return s.status!=='CANCELLED'; });
    if(filters.vehicle)  rows=rows.filter(function(s){ return s.vehicle===filters.vehicle; });
    if(filters.outletId) rows=rows.filter(function(s){ return s.outlet_id===filters.outletId; });
    if(filters.from){ var f=new Date(filters.from); rows=rows.filter(function(s){ return new Date(s.bill_date)>=f; }); }
    if(filters.to)  { var t=new Date(filters.to); t.setHours(23,59,59); rows=rows.filter(function(s){ return new Date(s.bill_date)<=t; }); }
    if(filters.search){
      var q=filters.search.toLowerCase();
      rows=rows.filter(function(s){ return String(s.bill_no||'').toLowerCase().indexOf(q)!==-1||String(s.outlet_name||'').toLowerCase().indexOf(q)!==-1; });
    }
    rows.sort(function(a,b){ return new Date(b.bill_date)-new Date(a.bill_date); });
    return filters.limit?rows.slice(0,filters.limit):rows;
  }

  return { createSale:createSale, applyPayment:applyPayment, outstanding:outstanding, detail:detail, list:list };
})();

/* ════════════════════════════════════════════════════════════
   STOCK SERVICE
════════════════════════════════════════════════════════════ */
var StockService = (function(){

  function position(location){
    var ledger=Repository.readAll('STOCK_LEDGER');
    var totals={};
    ledger.filter(function(r){ return !location||r.location===location; })
      .forEach(function(r){ totals[r.sku_code]=(totals[r.sku_code]||0)+Number(r.qty_cases); });
    var skuMap={};
    Repository.readAll('SKU_MASTER').forEach(function(s){ skuMap[s.sku_code]=s; });
    return Object.keys(totals).filter(function(k){ return totals[k]!==0; }).map(function(k){
      var s=skuMap[k]||{};
      return {sku_code:k,item_name:s.item_name||k,brand:s.brand||'',qty_cases:totals[k],mrp:s.mrp||0,case_pack:s.case_pack||0};
    });
  }

  function ledgerEntry(date,sku,name,mvt,loc,qty,ref){
    return {ledger_id:Utilities.getUuid(),txn_date:date,sku_code:sku,item_name:name,movement_type:mvt,location:loc,qty_cases:qty,ref_doc:ref};
  }

  function loadOut(vehicle,lines,date){
    date=date||new Date();
    var skuMap={}; Repository.readAll('SKU_MASTER').forEach(function(s){ skuMap[s.sku_code]=s; });
    var ref='LO-'+vehicle+'-'+Utilities.formatDate(date,APP.TIMEZONE,'yyyyMMdd');
    var rows=[];
    lines.forEach(function(l){
      var nm=(skuMap[l.skuCode]||{}).item_name||l.skuCode;
      rows.push(ledgerEntry(date,l.skuCode,nm,'LOADOUT','Godown A',-Math.abs(l.qtyCases),ref));
      rows.push(ledgerEntry(date,l.skuCode,nm,'LOADOUT',vehicle,   Math.abs(l.qtyCases),ref));
    });
    Repository.insertMany('STOCK_LEDGER',rows);
    return {done:true,lines:lines.length};
  }

  function loadIn(vehicle,lines,date){
    date=date||new Date();
    var skuMap={}; Repository.readAll('SKU_MASTER').forEach(function(s){ skuMap[s.sku_code]=s; });
    var ref='LI-'+vehicle+'-'+Utilities.formatDate(date,APP.TIMEZONE,'yyyyMMdd');
    var rows=[];
    lines.forEach(function(l){
      var nm=(skuMap[l.skuCode]||{}).item_name||l.skuCode;
      rows.push(ledgerEntry(date,l.skuCode,nm,'LOADIN',vehicle,   -Math.abs(l.qtyCases),ref));
      rows.push(ledgerEntry(date,l.skuCode,nm,'LOADIN','Godown A', Math.abs(l.qtyCases),ref));
    });
    Repository.insertMany('STOCK_LEDGER',rows);
    return {done:true};
  }

  return { position:position, loadOut:loadOut, loadIn:loadIn };
})();

/* ════════════════════════════════════════════════════════════
   PURCHASE SERVICE
════════════════════════════════════════════════════════════ */
var PurchaseService = (function(){

  function createPurchase(input){
    if(!input.lines||!input.lines.length) throw new Error('No purchase lines.');
    var poDate=input.poDate?new Date(input.poDate):new Date();
    var poNo  =DocNum.poNo(poDate);
    var skuMap={}; Repository.readAll('SKU_MASTER').forEach(function(s){ skuMap[s.sku_code]=s; });

    var computed=input.lines.map(function(l,idx){
      var gst=PricingEngine.gstForSku(l.skuCode);
      var c=PricingEngine.computeLineFromNetRate(Number(l.qtyCases),Number(l.rateCase),gst);
      c.skuCode=l.skuCode; c.freeCases=Number(l.freeCases||0);
      c.itemName=(skuMap[l.skuCode]||{}).item_name||l.skuCode;
      c.lineId=poNo+'-'+String(idx+1).padStart(2,'0');
      return c;
    });

    var totals=PricingEngine.invoiceTotals(computed);
    Repository.insert('PURCHASES',{
      po_no:poNo, po_date:poDate, supplier_name:input.supplierName||'',
      invoice_no:input.invoiceNo||'', warehouse:input.warehouse||'Godown A',
      taxable_amount:totals.taxable, gst_amount:totals.gTotal,
      total_amount:totals.grandTotal, status:'POSTED',
      created_by:input.createdBy||'', created_at:new Date()
    });

    var itemRows=computed.map(function(c){
      return { line_id:c.lineId, po_no:poNo, sku_code:c.skuCode, item_name:c.itemName,
               qty_cases:c.qtyCases, free_cases:c.freeCases, rate_case:c.netRate,
               taxable_amount:c.taxable, gst_pct:c.gstPct, gst_amount:c.gstTotal, line_total:c.lineTotal };
    });
    Repository.insertMany('PURCHASE_ITEMS',itemRows);

    var wh=input.warehouse||'Godown A';
    var ledger=[];
    computed.forEach(function(c){
      if(c.qtyCases>0) ledger.push({ledger_id:Utilities.getUuid(),txn_date:poDate,sku_code:c.skuCode,item_name:c.itemName,movement_type:'PURCHASE',location:wh,qty_cases:c.qtyCases,ref_doc:poNo});
      if(c.freeCases>0) ledger.push({ledger_id:Utilities.getUuid(),txn_date:poDate,sku_code:c.skuCode,item_name:c.itemName,movement_type:'FREE_PURCHASE',location:wh,qty_cases:c.freeCases,ref_doc:poNo});
    });
    Repository.insertMany('STOCK_LEDGER',ledger);
    return {poNo:poNo,totals:totals};
  }

  return { createPurchase:createPurchase };
})();
