(function(){
  var modules=Object.create(null), cache=Object.create(null);
  window.define=function(name,deps,factory){modules[name]={deps:deps,factory:factory};};
  function req(name){
    if(cache[name]) return cache[name].exports;
    var m=modules[name]; if(!m) throw new Error("module "+name);
    var exp={}; cache[name]={exports:exp};
    var args=m.deps.map(function(d){return d==="require"?req:d==="exports"?exp:req(d);});
    m.factory.apply(null,args); return exp;
  }
  function load(src, done){
    var s=document.createElement("script"); s.src=src; s.onload=done; s.onerror=done; document.head.appendChild(s);
  }
  function format(value, unit, locale){
    if(typeof value==="string") return value;
    if(value==null) return "—";
    if(unit==="currency") return new Intl.NumberFormat(locale==="he"?"he-IL":"en-US",{style:"currency",currency:"ILS",maximumFractionDigits:0}).format(value);
    if(unit==="percent") return new Intl.NumberFormat(locale).format(value)+"%";
    if(unit==="months") return new Intl.NumberFormat(locale).format(value)+" "+(locale==="he"?"חודשים":"months");
    if(unit==="years") return new Intl.NumberFormat(locale).format(value)+" "+(locale==="he"?"שנים":"years");
    return new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(value);
  }
  function label(def,key,locale){var e=def.labels[key];return e?(locale==="he"?e.he:e.en):key;}
  function render(def, out, locale){
    var box=document.getElementById("calc-result"); if(!box) return;
    var rows=out.rows.map(function(row){return '<div class="calc-row"><dt>'+label(def,row.key,locale)+'</dt><dd>'+format(row.value,row.unit,locale)+'</dd></div>';}).join("");
    box.innerHTML='<p class="calc-primary"><span>'+label(def,out.primary.key,locale)+'</span><strong>'+format(out.primary.value,out.primary.unit,locale)+'</strong></p><dl class="calc-rows">'+rows+'</dl>';
  }
  function run(){
    var form=document.querySelector("[data-calculator]"); if(!form) return;
    var locale=form.getAttribute("data-locale")==="he"?"he":"en";
    var def=req("src/lib/calculators/public").getCalculator(form.getAttribute("data-calculator"));
    if(!def) return;
    function inputs(){var out={}; for(var i=0;i<def.fields.length;i++){var f=def.fields[i]; var el=form.querySelector("[name='"+f.id+"']"); var v=el?Number(el.value):f.defaultValue; out[f.id]=Number.isFinite(v)?v:f.defaultValue;} return out;}
    function update(){render(def,def.compute(inputs()),locale);}
    form.addEventListener("input",update);
    var reset=document.querySelector("[data-calc-reset]");
    if(reset) reset.addEventListener("click",function(){for(var i=0;i<def.fields.length;i++){var f=def.fields[i]; var el=form.querySelector("[name='"+f.id+"']"); if(el) el.value=String(f.defaultValue);} update();});
    update();
  }
  load(document.currentScript.src.replace(/calc\.js.*$/,"core.js"), function(){
    try{run();}catch(e){if(window.console) console.warn("calculator unavailable",e);}
  });
})();