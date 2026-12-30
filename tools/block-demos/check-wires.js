/* Checks that every wire in every block demo uses ports that really exist (a wrong port name leaves a gap in the recorded graph). Usage: node check-wires.js with the renderer served on :8801 (URL=… to change). */
const { chromium } = require(process.env.PW||'playwright');const fs=require('fs');
const D=__dirname;
(async()=>{const br=await chromium.launch();const pg=await(await br.newContext()).newPage();await pg.goto(process.env.URL||'http://localhost:8801/');await pg.waitForTimeout(1200);
await pg.addScriptTag({path:D+'/core.js'});for(const f of fs.readdirSync(D).filter(x=>/^recipes-/.test(x)).sort())await pg.addScriptTag({path:D+'/'+f});
const code=fs.readFileSync(require('path').join(D,'../../plugins/block-extras/block-extras.js'),'utf8');
await pg.evaluate((code)=>{(window.VXHost||VXHost).plugins_.activate({manifest:{id:'block-extras'},code,disposers:[],contrib:{}});},code);
const bad=await pg.evaluate(()=>{const out=[];const chk=(id,g,path)=>{const byId=Object.fromEntries(g.nodes.map(n=>[n.id,n]));for(const w of g.wires){const a=byId[w.from],b=byId[w.to];if(!a||!b){out.push(id+' dangling wire');continue}
 const da=VXRT.blocks[a.type],db=VXRT.blocks[b.type];if(!da||!db){out.push(id+' unknown block '+(da?b.type:a.type));continue}
 const pa=VXRT.ports(da,Object.assign(VXRT.paramDefaults(da),a.params||{}),a),pb=VXRT.ports(db,Object.assign(VXRT.paramDefaults(db),b.params||{}),b);
 const oa=pa.outputs.map(p=>p.id),ib=pb.inputs.map(p=>p.id);if(!oa.includes(w.out))out.push(id+': '+a.type+' has no output "'+w.out+'" ('+oa.join(',')+')');if(!ib.includes(w.in))out.push(id+': '+b.type+' has no input "'+w.in+'" ('+ib.join(',')+')');}
 for(const n of g.nodes)if(n.graph)chk(id+'>'+n.type,n.graph)};
 for(const id of Object.keys(window.__demos)){try{const m=window.__mk(id);for(const b of Object.values(m.project.behaviors))chk(id,b.graph);for(const s of (m.project.scenes||[]))if(s.graph)chk(id,s.graph)}catch(e){out.push(id+' ERR '+e.message)}}return out});
console.log(bad.length);console.log(bad.join('\n'));await br.close();})();
