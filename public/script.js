const urlInput = document.getElementById('urlInput');
const proxyBtn = document.getElementById('proxyBtn');
const directBtn = document.getElementById('directBtn');
const outputSection = document.getElementById('outputSection');
const output = document.getElementById('output');
const closeOut = document.getElementById('closeOut');

function showOutput(text){outputSection.hidden=false;output.textContent=text;}
function hideOutput(){outputSection.hidden=true;output.textContent='';}

directBtn.addEventListener('click',()=>{
  const u = urlInput.value.trim();
  if(!u) return alert('Paste a URL first.');
  try{window.open(u,'_blank','noopener');}catch(e){alert('Invalid URL');}
});

proxyBtn.addEventListener('click',async()=>{
  const target = urlInput.value.trim();
  if(!target) return alert('Paste a URL first.');
  showOutput('Loading...');
  try{
    const r = await fetch('/api/proxy?url='+encodeURIComponent(target));
    const ct = r.headers.get('content-type')||'';
    if(ct.includes('json') || ct.includes('text/')){
      const text = await r.text();
      showOutput(text);
    } else {
      showOutput('Binary response received. Status: ' + r.status + ' Content-Type: ' + ct + '\nOpen in new tab to view.');
    }
  }catch(err){showOutput('Proxy error: '+err.toString());}
});

closeOut.addEventListener('click', hideOutput);
