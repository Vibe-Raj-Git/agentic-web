export async function mount() {
  const status=document.getElementById('assistant-status');
  try {
    const {boot}=await import('./runtime/index.js');
    const {engine}=await boot('#agent-app',{
      originUrl:new URL('./',import.meta.url).href,
      sandboxWorkerUrl:new URL('./runtime/sandbox-worker.js',import.meta.url).href
    });
    engine.onConsent=async()=> 'decline';
    status.textContent='Choose your provider in AI model settings. Provider charges may apply.';
    for (const button of document.querySelectorAll('.starters button')) {
      button.disabled=false;
      button.onclick=()=>{
        const input=document.querySelector('#agent-app #ns-input');
        if (!input) return;
        input.value=button.dataset.prompt;
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.focus();
      };
    }
    return engine;
  } catch {
    status.textContent='AI Concierge unavailable. The map and city dashboard still work independently.';
    return null;
  }
}
if (typeof document!=='undefined') await mount();
