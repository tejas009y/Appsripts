/**
 * 03_PricingEngine.gs — All GST arithmetic. Single source of truth.
 *
 * Standard Rate (Incl GST) is what an outlet pays per case, all-in.
 * Receipt shows:  Net Rate  +  CGST%  +  SGST%  =  Line Total
 *
 * Free-item GST (GST Rule 28/CGST): Even free scheme goods attract GST
 * on the transaction value of similar goods (= same net rate × free qty).
 * Free items appear ONLY when freeCases > 0.
 */

var PricingEngine = (function(){

  function r2(n){ return Math.round(n*100)/100; }

  /**
   * computeLineFromInclRate — primary path for new DMS bills.
   * @param {number} qtyCases      paid quantity in cases
   * @param {number} inclRate      std_rate_incl per case (GST-inclusive)
   * @param {number} gstPct        e.g. 5 or 40
   * @param {number} freeCases     free scheme cases (0 if none)
   */
  function computeLineFromInclRate(qtyCases, inclRate, gstPct, freeCases){
    freeCases  = Number(freeCases)||0;
    var divisor= 1+gstPct/100;
    var netRate= r2(inclRate/divisor);
    var half   = gstPct/2;

    // ── Paid portion ──────────────────────────────────────────
    var taxable  = r2(qtyCases*netRate);
    var cgst     = r2(taxable*half/100);
    var sgst     = cgst;
    var gstTotal = r2(cgst+sgst);
    var lineTot  = r2(taxable+gstTotal);     // == r2(qtyCases * inclRate)

    // ── Free portion: GST on same net rate per GST law ────────
    var freeTax=0, freeCgst=0, freeSgst=0;
    if(freeCases>0){
      freeTax  = r2(freeCases*netRate);
      freeCgst = r2(freeTax*half/100);
      freeSgst = freeCgst;
    }

    return {
      qtyCases:qtyCases, freeCases:freeCases,
      stdRateIncl:r2(inclRate), netRate:netRate,
      gstPct:gstPct, cgstPct:half, sgstPct:half,
      taxable:taxable, cgst:cgst, sgst:sgst,
      gstTotal:gstTotal, lineTotal:lineTot,
      freeTaxable:freeTax, freeCgst:freeCgst, freeSgst:freeSgst,
      freeGstTotal:r2(freeCgst+freeSgst)
    };
  }

  /**
   * computeLineFromNetRate — for purchase entry & archive display.
   */
  function computeLineFromNetRate(qtyCases, netRate, gstPct){
    var half   = gstPct/2;
    var taxable= r2(qtyCases*netRate);
    var cgst   = r2(taxable*half/100);
    var sgst   = cgst;
    var gstTot = r2(cgst+sgst);
    return {
      qtyCases:qtyCases, netRate:r2(netRate), gstPct:gstPct,
      cgstPct:half, sgstPct:half,
      taxable:taxable, cgst:cgst, sgst:sgst,
      gstTotal:gstTot, lineTotal:r2(taxable+gstTot),
      stdRateIncl:r2(netRate*(1+gstPct/100))
    };
  }

  /**
   * Aggregate lines → invoice-level totals.
   * Splits GST by bucket (5%, 12%, 40%) for receipt footer.
   */
  function invoiceTotals(lines){
    var t={taxable:0,g5:0,g12:0,g40:0,gTotal:0,freeTax:0,freeGst:0};
    lines.forEach(function(l){
      t.taxable += l.taxable||0;
      t.gTotal  += l.gstTotal||0;
      t.freeTax += l.freeTaxable||0;
      t.freeGst += l.freeGstTotal||0;
      if(l.gstPct===5)       t.g5  += l.gstTotal||0;
      else if(l.gstPct===12) t.g12 += l.gstTotal||0;
      else if(l.gstPct===40) t.g40 += l.gstTotal||0;
    });
    Object.keys(t).forEach(function(k){ t[k]=r2(t[k]); });
    var raw = r2(t.taxable+t.gTotal);
    t.roundOff   = r2(Math.round(raw)-raw);
    t.grandTotal = Math.round(raw);
    return t;
  }

  /** Reads GST% from SKU_MASTER (authoritative). Throws if SKU unknown. */
  function gstForSku(skuCode){
    var s=Repository.findByPk('SKU_MASTER',skuCode);
    if(!s) throw new Error('Unknown SKU "'+skuCode+'"');
    return Number(s.gst_percent);
  }

  return { computeLineFromInclRate:computeLineFromInclRate,
           computeLineFromNetRate:computeLineFromNetRate,
           invoiceTotals:invoiceTotals, gstForSku:gstForSku, r2:r2 };
})();


/* ════════════════════════════════════════════════════════════
   04_FuzzySearch.gs
   OCR-style smart matching for SKUs and Outlets.
   "SM CH 10" → Smoodh Chocolate Tetra 60ml MRP₹10
   "kri su tat" → Krishna Super Market, Tathawade
════════════════════════════════════════════════════════════ */

var FuzzySearch = (function(){

  /* Abbreviation expansion dictionary */
  var ABBR = {
    // Brands
    'sm':['smoodh'],'af':['appy fizz'],'bf':['b fizz'],'bfiz':['b fizz'],
    'afiz':['appy fizz'],'ac':['appy classic'],'bl':['bailey','bailley'],
    'bly':['bailey','bailley'],'fr':['frooti'],'fm':['frooti'],
    'mt':['masti'],'ms':['masti'],'ox':['oxyterra'],'og':['oxygreth'],
    'sy':['sahyadri'],'bis':['bisleri'],'ved':['vedika'],
    'cs':['club soda'],'jm':['jeera masala','fantasy'],
    // Categories / Flavours
    'ch':['chocolate','chocalate'],'choc':['chocolate'],
    'hz':['hazelnut'],'hazel':['hazelnut'],
    'car':['caramel','toffee caramel'],'cara':['caramel'],
    'las':['lassi'],'kbd':['kesar badam'],'bad':['badam'],
    'van':['vanilla'],'straw':['strawberry'],
    // Packaging
    'pet':['pet bottle','pet'],'tp':['tetra pack','carton pack'],
    'tet':['tetra'],'can':['can'],'tca':['tca'],
    'cp':['carton pack'],
    // Generic
    'wat':['water'],'wat1':['water'],'dw':['drinking water'],
    'pkg':['packaged'],'min':['mineral']
  };

  function tokenise(q){
    return String(q||'').toLowerCase()
      .replace(/[^a-z0-9\s]/g,' ')
      .split(/\s+/).filter(function(t){ return t.length>0; });
  }

  function expandToken(tok){
    var res=[tok];
    if(ABBR[tok]) res=res.concat(ABBR[tok]);
    // Try partial: if token is prefix of an expansion key
    Object.keys(ABBR).forEach(function(k){
      if(k.indexOf(tok)===0 && tok.length>=2) res=res.concat(ABBR[k]);
    });
    return res;
  }

  /** Build searchable string for a SKU record */
  function skuSearchStr(s){
    return [s.item_name, s.brand, s.category||'', s.packaging||'',
            String(s.mrp||''), String(s.volume_ml||''), String(s.case_pack||''),
            s.sku_code||''].join(' ').toLowerCase();
  }

  /** Score how well tokens match a SKU */
  function skuScore(tokens, sku, searchStr){
    var score=0;
    tokens.forEach(function(tok){
      var exps=expandToken(tok);
      exps.forEach(function(exp){
        if(searchStr.indexOf(exp)!==-1){
          score += (exp.length>3?3:exp.length>2?2:1);
        }
      });
      // Numeric match: MRP, volume_ml, case_pack (exact wins)
      var num=parseFloat(tok);
      if(!isNaN(num)){
        if(Math.abs(Number(sku.mrp)-num)<0.01)         score+=5;
        else if(Math.abs(Number(sku.volume_ml)-num)<1)  score+=4;
        else if(Math.abs(Number(sku.case_pack)-num)<0.5)score+=3;
      }
    });
    return score;
  }

  /** Score how well tokens match an outlet record */
  function outletScore(tokens, outlet){
    var searchStr=[outlet.outlet_name||'',outlet.area||'',outlet.beat||'',
                   outlet.outlet_type||'',String(outlet.outlet_id||'')].join(' ').toLowerCase();
    var score=0;
    var words=searchStr.split(/\s+/);
    tokens.forEach(function(tok){
      if(searchStr.indexOf(tok)!==-1) score+=tok.length;
      words.forEach(function(w){
        if(w.indexOf(tok)===0) score+=3;  // prefix match on individual word
        if(tok===w) score+=2;              // exact word match bonus
      });
    });
    return score;
  }

  /**
   * searchSkus(query, skuRows, topN) → sorted [{sku, score}]
   * Also enriches each result with has_rate and std_rate_incl if rateMap supplied.
   */
  function searchSkus(query, skuRows, rateMap, topN){
    topN=topN||30;
    rateMap=rateMap||{};
    var tokens=tokenise(query);
    if(!tokens.length) return skuRows.slice(0,topN).map(function(s){ return enrichSku_(s,rateMap); });

    return skuRows.map(function(s){
      var ss=skuSearchStr(s);
      return { s:s, score:skuScore(tokens,s,ss) };
    }).filter(function(r){ return r.score>0; })
      .sort(function(a,b){ return b.score-a.score; })
      .slice(0,topN)
      .map(function(r){ return enrichSku_(r.s,rateMap); });
  }

  function enrichSku_(sku, rateMap){
    var rate=rateMap[sku.sku_code]||null;
    return Object.assign({},sku,{
      std_rate_incl: rate?Number(rate.std_rate_incl):null,
      std_rate_net:  rate?Number(rate.std_rate_net):null,
      has_rate:      !!rate
    });
  }

  /**
   * searchOutlets(query, outletRows, topN) → sorted outlets
   */
  function searchOutlets(query, outletRows, topN){
    topN=topN||20;
    if(!query||!query.trim()) return outletRows.slice(0,topN);
    var tokens=tokenise(query);
    if(!tokens.length) return outletRows.slice(0,topN);

    return outletRows.map(function(o){
      return { o:o, score:outletScore(tokens,o) };
    }).filter(function(r){ return r.score>0; })
      .sort(function(a,b){ return b.score-a.score; })
      .slice(0,topN)
      .map(function(r){ return r.o; });
  }

  return { searchSkus:searchSkus, searchOutlets:searchOutlets, tokenise:tokenise };
})();
