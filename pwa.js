if('serviceWorker' in navigator && location.protocol!=='file:'){
 const status=document.querySelector('#offlineStatus'),pill=document.querySelector('.offline-pill');
 const message=(text)=>{status.textContent=text;pill.title=text;};
 navigator.serviceWorker.register('./sw.js').then(async reg=>{
   const installed=await Promise.race([navigator.serviceWorker.ready,new Promise(resolve=>setTimeout(()=>resolve(null),15000))]);
   if(!installed){message('Offline cache is not ready. Retry online or use the standalone HTML.');return;}
   message('Offline cache installed. Reopen this website offline after the initial successful download.');
   pill.dataset.ready='true';
   let controlled=Boolean(navigator.serviceWorker.controller);
   navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlled){message('An updated website is ready. Reload when you finish your current trip.');pill.dataset.update='true';}controlled=true;});
   reg.update().catch(()=>{});
 }).catch(()=>{message('Offline cache could not be installed. Use the standalone HTML as a backup.');});
}else if(location.protocol!=='file:'){document.querySelector('#offlineStatus').textContent='Offline caching requires HTTPS and service-worker support.';}
